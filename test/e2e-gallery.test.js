// End-to-end for the optional gallery-dl feature: extension -> native helper -> (fake) gallery-dl.
// The helper is installed with helper/install.sh into the test browser profile, exactly as a user would.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { start } = require('./server.js');
const { watchServiceWorker } = require('./sw-errors.js');

const ROOT = path.resolve(__dirname, '..');
const FAKE_GDL = path.join(__dirname, 'fixtures', 'fake-gallery-dl');

let server, base, context, worker, page, extId, userDir, dataDir, downloadsRoot, extDir, swWatch;

// The permission is optional (asked for in the popup). Tests can't click Chrome's
// prompt, so they load a copy of the extension with it granted up front.
function extensionCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-ext-'));
  for (const item of ['manifest.json', 'src', 'icons']) fs.cpSync(path.join(ROOT, item), path.join(dir, item), { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  m.permissions.push('nativeMessaging');
  delete m.optional_permissions;
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m));
  return dir;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function jobs() {
  return worker.evaluate(async () => (await chrome.storage.session.get('galleryJobs')).galleryJobs || []);
}

async function waitForJob(predicate, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const job = (await jobs()).find(predicate);
    if (job) return job;
    await sleep(100);
  }
  throw new Error('job not found: ' + JSON.stringify(await jobs()));
}

test.before(async () => {
  server = await start();
  base = `http://127.0.0.1:${server.address().port}`;
  userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-gprofile-'));
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-helper-'));
  downloadsRoot = fs.mkdtempSync(path.join(os.homedir(), 'ig-test-downloads-'));
  extDir = extensionCopy();
  context = await chromium.launchPersistentContext(userDir, {
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--remote-debugging-port=0'],
  });
  worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  swWatch = await watchServiceWorker(userDir);
  extId = new URL(worker.url()).host;
  await sleep(500);
  for (const p of context.pages()) if (p.url().startsWith('chrome-extension://')) await p.close();
  await worker.evaluate(
    async (root) => {
      await chrome.storage.sync.set({ folder: 'Galleries' });
      await chrome.storage.local.set({ downloadsRoot: root });
    },
    downloadsRoot
  );
  page = await context.newPage();
  await page.goto(`${base}/page.html`);
});

test.after(async () => {
  await swWatch?.close();
  await context?.close();
  server?.close();
  fs.rmSync(downloadsRoot, { recursive: true, force: true });
});

test('before setup: no menu item, and a clear message if asked anyway', async () => {
  const status = await worker.evaluate(() => helperStatus());
  assert.equal(status.installed, false);
  assert.equal(status.permission, true);
  const tab = await worker.evaluate(async () => (await chrome.tabs.query({ url: '*://127.0.0.1/*' }))[0]);
  await worker.evaluate((t) => startGallery('https://x.test/album/1', t), tab);
  const job = await waitForJob((j) => j.state === 'error');
  assert.match(job.error, /need setting up/);
});

test('the installer registers the helper for this extension', async () => {
  const out = execFileSync('bash', [path.join(ROOT, 'helper', 'install.sh'), '--extension-id', extId], {
    env: { ...process.env, IMAGE_GRABBER_BROWSER_DIRS: userDir, IMAGE_GRABBER_DATA_DIR: dataDir, GALLERY_DL: FAKE_GDL },
    encoding: 'utf8',
  });
  assert.match(out, /Done/);
  const status = await worker.evaluate(() => refreshGalleryMenu());
  assert.equal(status.installed, true, JSON.stringify(status));
  assert.equal(status.galleryDlVersion, '9.9.9-fake');
});

test('a gallery downloads into Downloads/<folder>, with progress in the page', async () => {
  const tab = await worker.evaluate(async () => (await chrome.tabs.query({ url: '*://127.0.0.1/*' }))[0]);
  await worker.evaluate((t) => startGallery('https://x.test/album/42', t), tab);
  const job = await waitForJob((j) => j.url.endsWith('/album/42') && j.state !== 'running');
  assert.equal(job.state, 'done', JSON.stringify(job));
  assert.equal(job.files, 3);
  const folder = path.join(downloadsRoot, 'Galleries', 'fakesite', '42');
  assert.equal(job.folder, folder);
  assert.deepEqual(fs.readdirSync(folder).sort(), ['001.jpg', '002.jpg', '003.jpg']);
  const toast = await page.evaluate(() => document.getElementById('image-grab-toast-host')?.shadowRoot.textContent || '');
  assert.match(toast, /Gallery saved: 3 files/);
  // Cookies are off by default.
  const args = JSON.parse(fs.readFileSync(path.join(downloadsRoot, 'Galleries', 'fake-gdl-args.json'), 'utf8'));
  assert.ok(!args.includes('--cookies-from-browser'));
});

test('cookies setting is passed to gallery-dl', async () => {
  await worker.evaluate(() => chrome.storage.sync.set({ galleryCookies: true, cookiesBrowser: 'brave' }));
  await worker.evaluate(() => startGallery('https://x.test/album/43', null));
  await waitForJob((j) => j.url.endsWith('/album/43') && j.state === 'done');
  const args = JSON.parse(fs.readFileSync(path.join(downloadsRoot, 'Galleries', 'fake-gdl-args.json'), 'utf8'));
  assert.deepEqual(args.slice(args.indexOf('--cookies-from-browser'), args.indexOf('--cookies-from-browser') + 2), [
    '--cookies-from-browser',
    'brave',
  ]);
  await worker.evaluate(() => chrome.storage.sync.set({ galleryCookies: false }));
});

test('unsupported site shows gallery-dl\'s message', async () => {
  await worker.evaluate(() => startGallery('https://x.test/unsupported', null));
  const job = await waitForJob((j) => j.url.endsWith('/unsupported') && j.state !== 'running');
  assert.equal(job.state, 'error');
  assert.equal(job.error, "Unsupported URL 'https://x.test/unsupported'");
});

test('popup lists jobs; a running one can be cancelled; badge counts running jobs', async () => {
  await worker.evaluate(() => startGallery('https://x.test/slow/9', null));
  await waitForJob((j) => j.url.endsWith('/slow/9') && j.files > 0);
  assert.equal(await worker.evaluate(() => chrome.action.getBadgeText({})), '1');
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/src/popup.html`);
  await popup.waitForSelector('#g-ready:not([hidden])');
  assert.equal(await popup.evaluate(() => document.getElementById('gallery').open), true, 'opens while a job runs');
  const rows = await popup.locator('#g-jobs li').allTextContents();
  assert.ok(rows.some((r) => r.includes('x.test/slow/9') && r.includes('Cancel')), rows.join(' | '));
  await popup.locator('#g-jobs li', { hasText: 'slow/9' }).getByRole('button', { name: 'Cancel' }).click();
  const job = await waitForJob((j) => j.url.endsWith('/slow/9') && j.state !== 'running');
  assert.equal(job.state, 'cancelled');
  assert.equal(await worker.evaluate(() => chrome.action.getBadgeText({})), '');
  await popup.waitForFunction(() => document.querySelector('#g-jobs li')?.textContent.includes('Cancelled'));
  await popup.close();
});

test('the right-click menu item exists once set up', async () => {
  // Playwright can't open Chrome's context menu; check the item was created.
  const ok = await worker.evaluate(
    () =>
      new Promise((resolve) =>
        chrome.contextMenus.update('image-grabber-gallery', {}, () => resolve(!chrome.runtime.lastError))
      )
  );
  assert.equal(ok, true);
});

test('the extension logged no errors (e.g. unchecked runtime.lastError)', async () => {
  await sleepMs(300);
  assert.deepEqual(swWatch.errors, []);
});

function sleepMs(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
