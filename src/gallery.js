/* global ImageGrab, getSettings */
// Optional: whole-gallery downloads through gallery-dl, via the native helper
// (helper/install.sh). Nothing here runs until the user has set the helper up:
// the nativeMessaging permission is optional, and the right-click menu item only
// appears once the helper answers.

const NATIVE_HOST = 'io.github.mattbx.image_grabber';
const MENU_ID = 'image-grabber-gallery';
const MAX_JOBS_SHOWN = 8;

const galleryJobs = new Map(); // id -> job (also mirrored to storage.session for the popup)
let jobSeq = 0;

async function hasNativePermission() {
  return chrome.permissions.contains({ permissions: ['nativeMessaging'] });
}

/** { permission, installed, galleryDlVersion?, home?, error? } */
async function helperStatus() {
  if (!(await hasNativePermission())) return { permission: false, installed: false };
  try {
    const r = await chrome.runtime.sendNativeMessage(NATIVE_HOST, { type: 'hello' });
    if (r && r.ok) return { permission: true, installed: true, ...r };
    return { permission: true, installed: false, error: (r && r.error) || 'The helper did not answer' };
  } catch (err) {
    return { permission: true, installed: false, error: String(err && err.message ? err.message : err) };
  }
}

async function refreshGalleryMenu() {
  const status = await helperStatus();
  await chrome.contextMenus.removeAll();
  if (status.installed) {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Download gallery with gallery-dl',
      contexts: ['page', 'link', 'image'],
    });
  }
  return status;
}

/** Downloads folder on disk: learned from finished image downloads, else ~/Downloads. */
async function downloadsRoot(home) {
  const { downloadsRoot: learned } = await chrome.storage.local.get('downloadsRoot');
  return learned || `${home.replace(/\/+$/, '')}/Downloads`;
}

async function publishJobs() {
  const list = [...galleryJobs.values()]
    .sort((a, b) => b.started - a.started)
    .slice(0, MAX_JOBS_SHOWN)
    .map(({ port, toast, ...rest }) => rest);
  const running = list.filter((j) => j.state === 'running').length;
  chrome.action.setBadgeBackgroundColor({ color: '#1d1d1f' });
  chrome.action.setBadgeText({ text: running ? String(running) : '' });
  await chrome.storage.session.set({ galleryJobs: list });
}

function galleryToast(job, state, text) {
  if (!job.toast) return;
  const { tabId, frameId } = job.toast;
  chrome.tabs.sendMessage(tabId, { type: 'toast', toastId: job.id, state, text }, { frameId }).catch(() => {});
}

function progressText(job) {
  const extra = job.skipped ? `, ${job.skipped} already saved` : '';
  return `Gallery: ${job.files} file${job.files === 1 ? '' : 's'}${extra}…`;
}

async function startGallery(url, tab) {
  const status = await helperStatus();
  const id = `g${Date.now()}-${++jobSeq}`;
  const job = {
    id,
    url,
    title: shortTitle(url),
    state: 'running',
    files: 0,
    skipped: 0,
    folder: null,
    error: null,
    started: Date.now(),
    toast: tab && tab.id >= 0 ? { tabId: tab.id, frameId: 0 } : null,
  };
  galleryJobs.set(id, job);
  if (job.toast) {
    await chrome.tabs
      .sendMessage(job.toast.tabId, { type: 'toast-open', toastId: id, text: 'Starting gallery-dl…' }, { frameId: 0 })
      .catch(() => (job.toast = null));
  }
  if (!status.installed) {
    return finish(job, 'error', 'Gallery downloads need setting up: open the Image Grabber popup');
  }

  const settings = await getSettings();
  const folder = ImageGrab.sanitizeFolder(settings.folder);
  const root = await downloadsRoot(status.home);
  const dest = folder ? `${root}/${folder}` : root;

  const port = chrome.runtime.connectNative(NATIVE_HOST);
  job.port = port;
  let lastToast = 0;
  port.onMessage.addListener((msg) => {
    if (msg.type === 'file') {
      job.files = msg.files;
      job.skipped = msg.skippedCount;
      job.folder = job.folder || (msg.path ? msg.path.replace(/\/[^/]*$/, '') : null);
      if (Date.now() - lastToast > 250) {
        lastToast = Date.now();
        galleryToast(job, 'busy', progressText(job));
        publishJobs();
      }
    } else if (msg.type === 'done') {
      job.folder = msg.folder || job.folder;
      if (msg.ok) {
        const text =
          job.files || !job.skipped
            ? `Gallery saved: ${job.files} file${job.files === 1 ? '' : 's'}`
            : `Gallery already saved (${job.skipped} files)`;
        finish(job, 'done', text);
      } else {
        finish(job, msg.error === 'Cancelled' ? 'cancelled' : 'error', msg.error || 'gallery-dl failed');
      }
      port.disconnect();
    }
  });
  port.onDisconnect.addListener(() => {
    if (job.state === 'running') {
      const err = chrome.runtime.lastError;
      finish(job, 'error', `The helper stopped${err && err.message ? `: ${err.message}` : ''}`);
    }
  });
  port.postMessage({
    type: 'download',
    url,
    dest,
    cookiesBrowser: settings.galleryCookies ? settings.cookiesBrowser : null,
  });
  publishJobs();
}

function finish(job, state, text) {
  job.state = state;
  job.error = state === 'done' ? null : text;
  job.port = null;
  galleryToast(job, state === 'done' ? 'ok' : state === 'cancelled' ? 'warn' : 'error', text);
  publishJobs();
}

function shortTitle(url) {
  try {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, '');
    return u.hostname.replace(/^www\./, '') + (path.length > 40 ? '…' + path.slice(-40) : path);
  } catch {
    return url;
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  startGallery(info.linkUrl || info.pageUrl, tab);
});

chrome.runtime.onStartup.addListener(() => {
  refreshGalleryMenu();
  chrome.storage.session.set({ galleryJobs: [] });
});
chrome.permissions.onAdded.addListener(() => refreshGalleryMenu());
chrome.permissions.onRemoved.addListener(() => refreshGalleryMenu());

// Messages from the popup.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('gallery-')) return false;
  // Only the extension's own pages (popup, settings), never a web page's content script.
  if (!sender.url || !sender.url.startsWith(chrome.runtime.getURL(''))) return false;
  if (msg.type === 'gallery-status') {
    refreshGalleryMenu().then(sendResponse);
    return true;
  }
  if (msg.type === 'gallery-cancel') {
    const job = galleryJobs.get(msg.id);
    if (job && job.port) job.port.postMessage({ type: 'cancel' });
    sendResponse({ ok: !!job });
    return false;
  }
  if (msg.type === 'gallery-reveal') {
    chrome.runtime.sendNativeMessage(NATIVE_HOST, { type: 'reveal', path: msg.path }).then(sendResponse, (err) =>
      sendResponse({ ok: false, error: String(err && err.message ? err.message : err) })
    );
    return true;
  }
  return false;
});
