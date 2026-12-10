// End-to-end: load the unpacked extension into Chromium and click on the fixture page.
// Run: npm run test:e2e   (set CHROMIUM_PATH to use a specific Chromium build)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { start } = require('./server.js');
const { watchServiceWorker } = require('./sw-errors.js');

const EXT = path.resolve(__dirname, '..');
const MOD = 'Meta'; // the default "save" modifier (Cmd on a Mac)

let server, base, context, worker, page, downloadDir, swWatch;

test.before(async () => {
  server = await start();
  base = `http://127.0.0.1:${server.address().port}`;
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-profile-'));
  downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-downloads-'));
  // Point the profile's own Downloads folder at a temp dir, like a real Chrome.
  fs.mkdirSync(path.join(userDir, 'Default'), { recursive: true });
  fs.writeFileSync(
    path.join(userDir, 'Default', 'Preferences'),
    JSON.stringify({ download: { default_directory: downloadDir, prompt_for_download: false } })
  );
  context = await chromium.launchPersistentContext(userDir, {
    headless: true,
    // Extensions need full Chromium, not Playwright's default headless shell.
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
    args: [
      `--disable-extensions-except=${EXT}`,
      `--load-extension=${EXT}`,
      '--remote-debugging-port=0',
      // Image-host addresses go to the local fixture server; no real site is contacted.
      `--host-resolver-rules=MAP t3.pixhost.cc 127.0.0.1:${server.address().port}, MAP img3.pixhost.cc 127.0.0.1:${server.address().port}`,
    ],
  });
  worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  swWatch = await watchServiceWorker(userDir);
  // Close the settings tab the extension opens on install.
  await new Promise((r) => setTimeout(r, 500));
  for (const p of context.pages()) if (p.url().startsWith('chrome-extension://')) await p.close();
  await worker.evaluate(() => chrome.storage.sync.set({ folder: 'Test Folder', saveCombo: 'meta', openCombo: 'alt' }));
  page = await context.newPage();
  // Playwright normally captures downloads and renames them; hand them back to Chrome
  // so the extension's folder and file naming run exactly as in a real browser.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' });
  await page.goto(`${base}/page.html`);
  await page.waitForLoadState('load');
});

test.after(async () => {
  await swWatch?.close();
  await context?.close();
  server?.close();
});

async function clearDownloads() {
  await worker.evaluate(() => chrome.downloads.erase({}));
}

/** Click with modifiers, then wait for exactly one finished download and return it. */
async function saveVia(selector, opts = {}) {
  await clearDownloads();
  await page.click(selector, { modifiers: [MOD], ...opts });
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const items = await worker.evaluate(() => chrome.downloads.search({}));
    const done = items.filter((i) => i.state === 'complete' || i.state === 'interrupted');
    if (done.length) return done[0];
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no download for ${selector}`);
}

const savedName = (item) => item.filename.split(/[\\/]/).slice(-2).join('/');
const fromPath = (item) => new URL(item.url).pathname;

test('plain image saves into the chosen folder', async () => {
  const item = await saveVia('#plain');
  assert.equal(item.state, 'complete');
  assert.equal(savedName(item), 'Test Folder/plain.png');
});

test('thumbnail linked to a full image saves the full image', async () => {
  assert.equal(fromPath(await saveVia('#direct')), '/img/full-direct.png');
});

test('image host page ending in .jpg: saves the real image, not the HTML', async () => {
  const item = await saveVia('#hostpage');
  assert.equal(fromPath(item), '/images/7/photo-full.png');
  assert.equal(item.mime, 'image/png');
});

test('attachment.php saves as a .png', async () => {
  const item = await saveVia('#attach');
  assert.equal(fromPath(item), '/attachment.php');
  assert.match(savedName(item), /^Test Folder\/attachment(\.php)?\.png$|^Test Folder\/attachment\.png$/);
});

test('thumbnail linked to an ordinary page keeps the clicked image', async () => {
  assert.equal(fromPath(await saveVia('#thread')), '/img/avatar.png');
});

test('carousel overlay: finds the image underneath', async () => {
  assert.equal(fromPath(await saveVia('#overlay')), '/img/slide.png');
});

test('srcset: saves the largest candidate', async () => {
  assert.equal(fromPath(await saveVia('#srcset')), '/img/large.png');
});

test('CSS background image', async () => {
  assert.equal(fromPath(await saveVia('#bg')), '/img/bg.png');
});

test('data-full attribute wins over the thumbnail', async () => {
  assert.equal(fromPath(await saveVia('#lazy')), '/img/lazy-full.png');
});

test('og:image page: thumbnail unless the site is in the host list, then the full image', async () => {
  assert.equal(fromPath(await saveVia('#og')), '/img/thumb-og.png');
  await worker.evaluate(async () => {
    const { imageHosts } = await chrome.storage.sync.get({ imageHosts: [] });
    await chrome.storage.sync.set({ imageHosts: [...imageHosts, '127.0.0.1'] });
  });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(fromPath(await saveVia('#og')), '/images/og-full.png');
});

test('second save of the same file gets a unique name', async () => {
  const a = await saveVia('#plain');
  assert.notEqual(savedName(a), 'Test Folder/plain.png');
  assert.match(savedName(a), /^Test Folder\/plain \(\d+\)\.png$/);
});

test('changing the folder takes effect immediately', async () => {
  await worker.evaluate(() => chrome.storage.sync.set({ folder: 'Other/Nested' }));
  await new Promise((r) => setTimeout(r, 200));
  const item = await saveVia('#overlay');
  assert.match(item.filename, /Other[\\/]Nested[\\/]slide\.png$/);
  await worker.evaluate(() => chrome.storage.sync.set({ folder: 'Test Folder' }));
});

test('Option+click opens the full image in a new tab next to the page', async () => {
  const [tab] = await Promise.all([context.waitForEvent('page'), page.click('#hostpage', { modifiers: ['Alt'] })]);
  await tab.waitForLoadState();
  assert.equal(new URL(tab.url()).pathname, '/images/7/photo-full.png');
  await tab.close();
});

test('Cmd+click on a text link is left alone (no download)', async () => {
  await clearDownloads();
  const [tab] = await Promise.all([
    context.waitForEvent('page', { timeout: 3000 }).catch(() => null),
    page.click('#textlink', { modifiers: [MOD] }),
  ]);
  await new Promise((r) => setTimeout(r, 800));
  const items = await worker.evaluate(() => chrome.downloads.search({}));
  assert.equal(items.length, 0);
  if (tab) await tab.close();
  // On Linux, Meta+click just follows the link (a Mac opens a background tab), so go back.
  if (!page.url().endsWith('/page.html')) await page.goto(`${base}/page.html`);
});

test('a web page posing as an image is cancelled, not saved', async () => {
  await clearDownloads();
  await page.click('#htmlimg', { modifiers: [MOD] });
  await page.waitForFunction(
    () => /web page/.test(document.getElementById('image-grab-toast-host')?.shadowRoot.textContent || ''),
    null,
    { timeout: 10000 }
  );
  const items = await worker.evaluate(() => chrome.downloads.search({ state: 'complete' }));
  assert.equal(items.length, 0);
});

test('a toast confirms the save', async () => {
  await saveVia('#plain');
  const text = await page.evaluate(() => {
    const host = document.getElementById('image-grab-toast-host');
    return host && host.shadowRoot.textContent;
  });
  assert.match(text, /Saved plain/);
});

// --- Lightboxes and viewers -------------------------------------------------------

test.describe('lightbox gallery', () => {
  test.before(async () => {
    await page.goto(`${base}/lightbox.html`);
  });

  async function openLightbox(thumb) {
    await page.click(thumb);
    await page.waitForFunction(() => {
      const img = document.getElementById('lbimg');
      return document.getElementById('lb').classList.contains('open') && img.complete && img.naturalWidth > 0;
    });
  }

  async function closeLightbox() {
    await page.evaluate(() => {
      document.getElementById('lb').classList.remove('open');
      document.querySelector('#lb .stage').classList.remove('zoomed');
    });
  }

  test('without the shortcut, the lightbox still zooms as normal', async () => {
    await openLightbox('#t1');
    const before = await page.evaluate(() => window.zoomCount);
    await page.click('#lb .zoom-layer');
    assert.equal(await page.evaluate(() => window.zoomCount), before + 1);
    await closeLightbox();
  });

  test('Cmd+click in a zoom lightbox saves the full image and does not zoom', async () => {
    await openLightbox('#t1');
    const before = await page.evaluate(() => window.zoomCount);
    const item = await saveVia('#lb .zoom-layer');
    assert.equal(fromPath(item), '/img/full-1.png');
    assert.equal(await page.evaluate(() => window.zoomCount), before, 'the page saw the click');
    await closeLightbox();
  });

  test('Option+click in a zoom lightbox opens the full image', async () => {
    await openLightbox('#t1');
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      page.click('#lb .zoom-layer', { modifiers: ['Alt'] }),
    ]);
    await tab.waitForLoadState();
    assert.equal(new URL(tab.url()).pathname, '/img/full-1.png');
    await tab.close();
    await closeLightbox();
  });

  test('lightbox showing a blob: image saves the picture', async () => {
    await openLightbox('#t2');
    const item = await saveVia('#lb .zoom-layer');
    assert.equal(item.state, 'complete');
    assert.equal(item.mime, 'image/png');
    assert.match(savedName(item), /^Test Folder\/Lightbox-photo( \(\d+\))?\.png$/);
    await closeLightbox();
  });

  test('carousel: skips the see-through slide on top', async () => {
    assert.equal(fromPath(await saveVia('#carousel')), '/img/active-slide.png');
  });

  test('image inside a shadow DOM viewer', async () => {
    assert.equal(fromPath(await saveVia('#sv')), '/img/shadow-full.png');
  });
});

// --- Album site: pixhost.cc thumbnails, /photo/ pages, iframe lightbox with a decoy ---

test.describe('album site', () => {
  test.before(async () => {
    await page.goto(`${base}/album.html`);
  });

  test('thumbnail linked to a photo page with #zoom saves the full image', async () => {
    const item = await saveVia('#a1');
    assert.equal(item.url, 'http://img3.pixhost.cc/images/7563/100__001.jpg');
    // The fixture serves PNG bytes, so Chrome may correct the extension to .png.
    assert.match(savedName(item), /^Test Folder\/100__001\.(jpg|png)$/);
  });

  test('photo page without a usable image: pixhost.cc thumbnail rewritten to full size', async () => {
    const item = await saveVia('#a2');
    assert.equal(item.url, 'http://img3.pixhost.cc/images/7563/101__002.jpg');
  });

  test('the site never sees the shortcut click (its popup does not open)', async () => {
    assert.equal(await page.evaluate(() => window.popupOpened || 0), 0);
  });

  test('svg placeholder with data-src saves the real image', async () => {
    assert.equal(fromPath(await saveVia('#lazysvg')), '/img/real-lazy.png');
  });

  for (const variant of ['data', 'file']) {
    test(`lightbox iframe with a transparent ${variant === 'data' ? 'data: SVG' : '.svg file'} on top saves the photo`, async () => {
      await page.evaluate((src) => {
        const f = document.getElementById('PhotoFrame');
        f.src = src;
        document.getElementById('lbwrap').classList.add('open');
      }, `/iframe_image.php?id=100&decoy=${variant}`);
      const frame = page.frameLocator('#PhotoFrame');
      await frame.locator('#real').waitFor();
      await page.waitForFunction(() => {
        const d = document.getElementById('PhotoFrame').contentDocument;
        const img = d && d.getElementById('real');
        return img && img.complete && img.naturalWidth > 0;
      });
      await clearDownloads();
      await frame.locator('#decoy').click({ modifiers: [MOD] });
      const deadline = Date.now() + 10000;
      let item;
      while (!item && Date.now() < deadline) {
        [item] = (await worker.evaluate(() => chrome.downloads.search({}))).filter((i) => i.state === 'complete');
        if (!item) await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(item, 'no download');
      assert.equal(item.url, 'http://img3.pixhost.cc/images/7563/100__001.jpg');
      await page.evaluate(() => document.getElementById('lbwrap').classList.remove('open'));
    });
  }
});

// --- Popup ---------------------------------------------------------------------------

test('choosing a recent folder keeps the chips in the same order', async () => {
  const id = new URL(worker.url()).host;
  const before = await worker.evaluate(() => chrome.storage.sync.get(['folder', 'recentFolders']));
  await worker.evaluate(() => chrome.storage.sync.set({ folder: 'Alpha', recentFolders: ['Alpha', 'Beta', 'Gamma'] }));
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/src/popup.html`);
  await popup.waitForSelector('#recent-chips button');
  await popup.click('#recent-chips button:nth-child(2)');
  await popup.waitForFunction(() => document.querySelector('#recent-chips button:nth-child(2)').getAttribute('aria-pressed') === 'true');
  const chips = await popup.$$eval('#recent-chips button', (bs) => bs.map((b) => [b.textContent, b.getAttribute('aria-pressed')]));
  assert.deepEqual(chips, [['Alpha', 'false'], ['Beta', 'true'], ['Gamma', 'false']]);
  const stored = await worker.evaluate(() => chrome.storage.sync.get(['folder', 'recentFolders']));
  assert.deepEqual(stored, { folder: 'Beta', recentFolders: ['Alpha', 'Beta', 'Gamma'] });
  // A new folder typed in goes first.
  await popup.fill('#folder', 'Delta');
  await popup.press('#folder', 'Enter');
  await popup.waitForFunction(() => document.querySelector('#recent-chips button').textContent === 'Delta');
  assert.deepEqual(await popup.$$eval('#recent-chips button', (bs) => bs.map((b) => b.textContent)), ['Delta', 'Alpha', 'Beta', 'Gamma']);
  await popup.close();
  await worker.evaluate((b) => chrome.storage.sync.set(b), { folder: before.folder ?? 'Image Grabber', recentFolders: before.recentFolders ?? [] });
});

// --- Optional gallery-dl feature, before setup ---------------------------------------

test('gallery feature is optional: no extra permission at install, setup steps in the popup', async () => {
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  assert.ok(!manifest.permissions.includes('nativeMessaging'));
  assert.deepEqual(manifest.optional_permissions, ['nativeMessaging']);
  const id = new URL(worker.url()).host;
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/src/popup.html`);
  await popup.click('#gallery summary');
  await popup.waitForSelector('#g-setup:not([hidden])');
  assert.equal(await popup.isVisible('#g-ready'), false);
  assert.equal(await popup.isVisible('#g-allow'), true);
  assert.match(await popup.textContent('#g-cmd'), new RegExp(`--extension-id ${id}$`));
  assert.equal(await popup.textContent('#g-id'), id);
  // Unpacked (not from the store): the double-click steps show, the store-only line doesn't.
  assert.equal(await popup.isVisible('#g-local'), true);
  assert.equal(await popup.isVisible('#g-store'), false);
  await popup.close();
});

test('the extension logged no errors (e.g. unchecked runtime.lastError)', async () => {
  await sleepMs(300);
  assert.deepEqual(swWatch.errors, []);
});

function sleepMs(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
