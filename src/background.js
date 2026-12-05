/* global ImageGrab */
// Background service worker: network probes, downloads and new tabs.
importScripts('shared.js', 'gallery.js');

const { DEFAULTS, sanitizeFolder, fileNameFor } = ImageGrab;

async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

// --- Probing a link: is it an image, or a page we need to look inside? ---------

const PROBE_TIMEOUT_MS = 12000;
const MAX_HTML_CHARS = 3_000_000;

async function probe(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(url, { credentials: 'include', redirect: 'follow', signal: ctrl.signal });
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok) {
      ctrl.abort();
      return { kind: 'error', status: res.status };
    }
    if (type.startsWith('image/')) {
      ctrl.abort(); // we only needed the headers
      return { kind: 'image', url: res.url || url };
    }
    if (type.includes('html') || type.includes('xml')) {
      const html = (await res.text()).slice(0, MAX_HTML_CHARS);
      return { kind: 'html', url: res.url || url, html };
    }
    ctrl.abort();
    return { kind: 'other', type };
  } catch (err) {
    return { kind: 'error', error: String(err && err.message ? err.message : err) };
  } finally {
    clearTimeout(timer);
  }
}

// --- Downloads ----------------------------------------------------------------
// We start the download, then name it in onDeterminingFilename, where Chrome
// already knows the server's file name and MIME type. That lets us add the
// right extension, and cancel anything that turns out to be a web page.

const jobsByUrl = new Map(); // url -> job, until Chrome assigns an id
const jobsById = new Map(); // download id -> job

function notify(job, state, text) {
  if (!job || job.tabId == null) return;
  chrome.tabs
    .sendMessage(job.tabId, { type: 'toast', toastId: job.toastId, state, text }, { frameId: job.frameId ?? 0 })
    .catch(() => {});
}

async function startDownload({ url, nameHint, toastId, note }, sender) {
  const settings = await getSettings();
  const job = {
    url,
    folder: sanitizeFolder(settings.folder),
    tabId: sender.tab ? sender.tab.id : null,
    frameId: sender.frameId,
    toastId,
    note,
    nameHint,
  };
  jobsByUrl.set(url, job);
  try {
    const id = await chrome.downloads.download({ url, saveAs: false, conflictAction: 'uniquify' });
    job.id = id;
    jobsById.set(id, job);
    return { ok: true, id };
  } catch (err) {
    jobsByUrl.delete(url);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const job = jobsById.get(item.id) || jobsByUrl.get(item.url);
  if (!job) return; // not ours: Chrome names it as usual
  jobsByUrl.delete(item.url);
  job.id = item.id;
  jobsById.set(item.id, job);

  const mime = (item.mime || '').toLowerCase();
  if (mime.includes('html')) {
    // Answer Chrome first: once the download is cancelled and erased, a late
    // suggest() fails with "Invalid downloadId".
    suggest();
    jobsById.delete(item.id);
    chrome.downloads
      .cancel(item.id)
      .then(() => chrome.downloads.erase({ id: item.id }))
      .catch(() => {});
    notify(job, 'error', 'That link is a web page, not an image');
    return;
  }
  const fromUrl = /^data:/.test(item.url) ? '' : item.filename || item.finalUrl || item.url;
  const name = fileNameFor(job.nameHint || fromUrl, mime);
  job.name = name;
  suggest({ filename: job.folder ? `${job.folder}/${name}` : name, conflictAction: 'uniquify' });
});

chrome.downloads.onChanged.addListener((delta) => {
  const job = jobsById.get(delta.id);
  if (!job || !delta.state) return;
  if (delta.state.current === 'complete') {
    jobsById.delete(delta.id);
    chrome.downloads.search({ id: delta.id }).then(([item]) => {
      rememberDownloadsRoot(item, job);
      const saved = item ? item.filename.split(/[\\/]/).pop() : job.name;
      notify(job, job.note ? 'warn' : 'ok', job.note ? `Saved ${saved} (${job.note})` : `Saved ${saved}`);
    });
  } else if (delta.state.current === 'interrupted') {
    jobsById.delete(delta.id);
    chrome.downloads.search({ id: delta.id }).then(([item]) => {
      if (item && item.error === 'USER_CANCELED') return; // we cancelled it (web page)
      notify(job, 'error', `Download failed${item && item.error ? ` (${item.error})` : ''}`);
    });
  }
});

/** Learn where Downloads is on disk (for gallery-dl), from a file we just saved there. */
function rememberDownloadsRoot(item, job) {
  if (!item || !item.filename || !item.filename.startsWith('/')) return;
  const suffix = `/${job.folder ? job.folder + '/' : ''}${item.filename.split('/').pop()}`;
  if (item.filename.endsWith(suffix)) {
    chrome.storage.local.set({ downloadsRoot: item.filename.slice(0, -suffix.length) });
  }
}

// --- Messages from the content script ------------------------------------------

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;
  if (msg.type === 'probe') {
    probe(msg.url).then(sendResponse);
    return true;
  }
  if (msg.type === 'download') {
    startDownload(msg, sender).then(sendResponse);
    return true;
  }
  if (msg.type === 'open') {
    getSettings().then((settings) => {
      const props = { url: msg.url, active: !settings.openInBackground };
      if (sender.tab) {
        props.index = sender.tab.index + 1;
        props.openerTabId = sender.tab.id;
        props.windowId = sender.tab.windowId;
      }
      chrome.tabs.create(props).then(
        () => sendResponse({ ok: true }),
        (err) => sendResponse({ ok: false, error: String(err && err.message ? err.message : err) })
      );
    });
    return true;
  }
  return false;
});

// Open the settings popup page once on install so the folder can be chosen.
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
  refreshGalleryMenu();
});
