// Records the real extension on a fake forum post: the store images, the popup shots and a
// recorded GIF (written to a temp folder; the README's docs/demo.gif comes from video/).
// Run: node scripts/demo/record.js   (needs ffmpeg; set CHROMIUM_PATH to pick a Chromium build)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..');
const W = 960;
const H = 560;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-demo-'));
const framesDir = path.join(tmp, 'frames');
fs.mkdirSync(framesDir);

// Simple "photos": layered landscapes drawn as SVG and rendered to JPEG.
const SCENES = {
  'lake-sunrise': ['#ffb88c', '#ff7e5f', '#5b7fa3', '#2c4a6b', '#ffd27f'],
  'ridge-walk': ['#a8d8ff', '#6fb1e6', '#4c7a4f', '#2f5233', '#ffffff'],
  'night-camp': ['#141e3c', '#2a3a6e', '#1c2a4a', '#0d1526', '#f5f1c8'],
};
function sceneSvg([sky1, sky2, hill1, hill2, sun]) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient></defs>
    <rect width="1200" height="800" fill="url(#s)"/><circle cx="820" cy="300" r="90" fill="${sun}" opacity=".9"/>
    <path d="M0 520 L220 340 L420 470 L640 300 L900 500 L1200 360 V800 H0Z" fill="${hill1}"/>
    <path d="M0 640 L300 520 L560 620 L860 540 L1200 640 V800 H0Z" fill="${hill2}"/></svg>`;
}

async function main() {
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
  );
  const photos = {};
  const p0 = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  for (const [name, colors] of Object.entries(SCENES)) {
    await p0.setContent(`<body style="margin:0">${sceneSvg(colors)}</body>`);
    photos[name] = await p0.screenshot({ type: 'jpeg', quality: 85 });
  }
  await browser.close();

  const server = http.createServer((req, res) => {
    const m = req.url.match(/^\/(full|thumbs)\/([\w-]+)\.jpg$/);
    if (m && photos[m[2]]) {
      res.writeHead(200, { 'content-type': 'image/jpeg' });
      return res.end(photos[m[2]]);
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(fs.readFileSync(path.join(__dirname, 'demo.html')));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const profile = path.join(tmp, 'profile');
  const downloads = path.join(tmp, 'downloads');
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true });
  fs.writeFileSync(
    path.join(profile, 'Default', 'Preferences'),
    JSON.stringify({ download: { default_directory: downloads, prompt_for_download: false } })
  );
  const context = await chromium.launchPersistentContext(profile, {
    headless: true,
    viewport: { width: W, height: H },
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
    args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  await new Promise((r) => setTimeout(r, 500));
  for (const p of context.pages()) if (p.url().startsWith('chrome-extension://')) await p.close();
  await worker.evaluate(() => chrome.storage.sync.set({ folder: 'Trip photos' }));

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' });
  await page.goto(base);

  // Overlay: a drawn cursor and a key badge (headless Chrome shows neither).
  const overlay = async (p) =>
    p.evaluate(() => {
      const c = document.createElement('div');
      c.id = 'demo-cursor';
      c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;width:22px;height:22px;transition:none';
      c.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22"><path d="M3 2 L3 18 L7.5 13.8 L10.6 20.5 L13.2 19.3 L10.2 12.8 L16 12.6 Z" fill="#000" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      const k = document.createElement('div');
      k.id = 'demo-key';
      k.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483646;pointer-events:none;padding:8px 16px;border-radius:10px;background:rgba(20,20,22,.88);color:#fff;font:600 17px -apple-system,BlinkMacSystemFont,sans-serif;display:none';
      document.documentElement.append(c, k);
    });
  await overlay(page);

  let frame = 0;
  let cur = { x: 120, y: 420 };
  const shot = async (p = page, n = 1) => {
    const buf = await p.screenshot({ type: 'png' });
    for (let i = 0; i < n; i++) fs.writeFileSync(path.join(framesDir, `f${String(frame++).padStart(4, '0')}.png`), buf);
  };
  const setCursor = (p, x, y) =>
    p.evaluate(([x, y]) => {
      const c = document.getElementById('demo-cursor');
      if (c) c.style.transform = `translate(${x - 3}px,${y - 2}px)`;
    }, [x, y]);
  const key = (p, text) =>
    p.evaluate((t) => {
      const k = document.getElementById('demo-key');
      if (!k) return;
      k.style.display = t ? 'block' : 'none';
      k.textContent = t || '';
    }, text);
  async function moveTo(x, y, steps = 12) {
    const from = { ...cur };
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      cur = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e };
      await page.mouse.move(cur.x, cur.y);
      await setCursor(page, cur.x, cur.y);
      await shot();
    }
  }
  const keyFrames = {};
  const keep = async (p, name) => (keyFrames[name] = await p.screenshot({ type: 'png' }));
  const hold = async (seconds, p = page) => {
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) await shot(p);
  };
  const centerOf = async (sel) => {
    const b = await page.locator(sel).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };

  await setCursor(page, cur.x, cur.y);
  await shot(page, 8);

  // 1. Cmd+click a thumbnail: the full image is saved.
  let t = await centerOf('.thumbs a:nth-child(1) img');
  await moveTo(t.x, t.y);
  await key(page, '⌘ Cmd + click  →  save');
  await shot(page, 4);
  await page.keyboard.down('Meta');
  await page.mouse.click(t.x, t.y);
  await page.keyboard.up('Meta');
  await hold(0.6);
  await keep(page, 'save');
  await hold(1.0);
  await key(page, null);

  // 2. Open the viewer normally, then Cmd+click inside it: saved, no zoom.
  t = await centerOf('.thumbs a:nth-child(3) img');
  await moveTo(t.x, t.y);
  await shot(page, 3);
  await page.mouse.click(t.x, t.y);
  await page.waitForFunction(() => document.querySelector('#lb img').complete);
  await setCursor(page, cur.x, cur.y);
  await shot(page, 6);
  await moveTo(W / 2 + 40, H / 2 - 10);
  await key(page, '⌘ Cmd + click in the viewer  →  save');
  await shot(page, 4);
  await page.keyboard.down('Meta');
  await page.mouse.click(cur.x, cur.y);
  await page.keyboard.up('Meta');
  await hold(0.6);
  await keep(page, 'viewer');
  await hold(1.0);
  await key(page, null);
  await page.evaluate(() => document.getElementById('lb').classList.remove('open'));

  // 3. Option+click: the full image opens in a new tab.
  t = await centerOf('.thumbs a:nth-child(2) img');
  await moveTo(t.x, t.y);
  await key(page, '⌥ Option + click  →  open in new tab');
  await shot(page, 5);
  const [tab] = await Promise.all([
    context.waitForEvent('page'),
    (async () => {
      await page.keyboard.down('Alt');
      await page.mouse.click(t.x, t.y);
      await page.keyboard.up('Alt');
    })(),
  ]);
  await hold(0.5);
  await tab.setViewportSize({ width: W, height: H });
  await tab.waitForLoadState();
  await new Promise((r) => setTimeout(r, 300));
  await overlay(tab);
  await tab.evaluate(() => document.getElementById('demo-cursor').remove());
  await key(tab, 'New tab: the full-size image');
  await keep(tab, 'open');
  await shot(tab, 22);

  // The popup, light and dark (README and the fourth store screenshot).
  await worker.evaluate(() =>
    chrome.storage.sync.set({ folder: 'Trip photos', recentFolders: ['Trip photos', 'Wallpapers', 'Forum saves'], openInBackground: true })
  );
  const extId = new URL(worker.url()).host;
  const popup = await context.newPage();
  for (const scheme of ['light', 'dark']) {
    await popup.emulateMedia({ colorScheme: scheme });
    await popup.setViewportSize({ width: 356, height: 100 }); // fullPage grows to the content
    await popup.goto(`chrome-extension://${extId}/src/popup.html`);
    await popup.waitForSelector('#recent-chips button');
    const buf = await popup.screenshot({ type: 'png', fullPage: true, scale: 'device' });
    fs.writeFileSync(path.join(ROOT, 'docs', `popup-${scheme}.png`), buf);
    keyFrames[`popup-${scheme}`] = buf;
  }

  await context.close();
  server.close();

  const out = path.join(tmp, 'demo-recorded.gif');
  const palette = path.join(tmp, 'palette.png');
  const vf = 'fps=12,scale=800:-1:flags=lanczos';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', path.join(framesDir, 'f%04d.png'), '-vf', `${vf},palettegen=stats_mode=diff`, palette]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', path.join(framesDir, 'f%04d.png'), '-i', palette, '-lavfi', `${vf} [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, out]);
  await storeAssets(keyFrames);
  const saved = fs.readdirSync(path.join(downloads, 'Trip photos'));
  console.log(`${frame} frames -> ${out} (${Math.round(fs.statSync(out).size / 1024)} KB); saved: ${saved.join(', ')}`);
}

// Chrome Web Store images: 1280x800 screenshots with a caption, and the 440x280 promo tile.
// Colours follow the popup's design (Figma "Image Grabber – UI").
async function storeAssets(frames) {
  const dir = path.join(ROOT, 'docs', 'store');
  fs.mkdirSync(dir, { recursive: true });
  const captions = {
    save: ['⌘ Cmd + click an image', 'It goes straight into your folder. No menus, no Save As.'],
    viewer: ['Works inside lightboxes and zoom viewers', 'The viewer never sees the click, so it saves instead of zooming.'],
    open: ['⌥ Option + click to open it', 'The full-size image opens in a new tab, next to the page.'],
  };
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
  const bg = 'background:#f2f2f4;color:#1d1d1f';
  const sub = 'color:#6e6e73';
  const data = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  let i = 1;
  for (const [name, [title, line]] of Object.entries(captions)) {
    await page.setContent(`<body style="margin:0;width:1280px;height:800px;${bg};font-family:${font};text-align:center;overflow:hidden">
      <div style="padding-top:44px;font-size:40px;font-weight:700;letter-spacing:-0.03em">${title}</div>
      <div style="margin-top:8px;font-size:21px;${sub}">${line}</div>
      <img src="${data(frames[name])}" style="margin-top:34px;width:960px;height:560px;border-radius:14px;border:1px solid #e1e1e5;box-shadow:0 20px 60px rgba(0,0,0,.12)"></body>`);
    await page.screenshot({ path: path.join(dir, `screenshot-${i++}.png`) });
  }
  // Fourth: the popup in light and dark.
  const pop = (buf) => `<img src="${data(buf)}" style="width:356px;border-radius:16px;border:1px solid #e1e1e5;box-shadow:0 20px 60px rgba(0,0,0,.14)">`;
  await page.setContent(`<body style="margin:0;width:1280px;height:800px;${bg};font-family:${font};display:flex;align-items:center;justify-content:center;gap:72px;overflow:hidden">
    <div style="width:380px">
      <div style="font-size:40px;font-weight:700;letter-spacing:-0.03em;line-height:1.15">Choose the folder once</div>
      <div style="margin-top:14px;font-size:21px;line-height:1.4;${sub}">Pick a folder inside Downloads, switch with one click, and set your own shortcuts. Light and dark.</div>
    </div>
    <div style="display:flex;gap:28px;align-items:flex-start">${pop(frames['popup-light'])}${pop(frames['popup-dark'])}</div></body>`);
  await page.screenshot({ path: path.join(dir, `screenshot-${i++}.png`) });

  const icon = fs.readFileSync(path.join(ROOT, 'icons', 'icon.svg'), 'utf8').replace('<svg ', '<svg width="112" height="112" ');
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<body style="margin:0;width:440px;height:280px;display:flex;flex-direction:column;align-items:center;justify-content:center;${bg};font-family:${font}">
    ${icon}<div style="margin-top:14px;font-size:30px;font-weight:700;letter-spacing:-0.03em">Image Grabber</div>
    <div style="margin-top:4px;font-size:15px;${sub}">Save any image with one click</div></body>`);
  await page.screenshot({ path: path.join(dir, 'promo-small-440x280.png') });
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
