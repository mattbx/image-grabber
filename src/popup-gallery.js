/* global ImageGrab */
// The popup's optional gallery-dl section.
(async function () {
  'use strict';
  const { DEFAULTS, COOKIE_BROWSERS } = ImageGrab;
  const $ = (id) => document.getElementById(id);
  const INSTALL_URL = 'https://raw.githubusercontent.com/mattbx/image-grabber/main/helper/install.sh';

  // A Chrome Web Store install has no helper folder to double-click (the store adds update_url),
  // so it only shows the Terminal command, which downloads the installer and passes the ID itself.
  const fromStore = 'update_url' in chrome.runtime.getManifest();
  $('g-local').hidden = fromStore;
  $('g-store').hidden = !fromStore;
  $('g-id').textContent = chrome.runtime.id;
  $('g-cmd').textContent = `bash -c "$(curl -fsSL ${INSTALL_URL})" install --extension-id ${chrome.runtime.id}`;
  function copyButton(button, source) {
    const label = button.textContent;
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copied';
      setTimeout(() => (button.textContent = label), 1500);
    });
  }
  copyButton($('g-copy-id'), $('g-id'));
  copyButton($('g-copy'), $('g-cmd'));

  async function refresh() {
    const status = await chrome.runtime.sendMessage({ type: 'gallery-status' });
    $('g-setup').hidden = status.installed;
    $('g-ready').hidden = !status.installed;
    $('g-step-allow').hidden = status.permission;
    if (status.installed) {
      $('g-version').textContent = `Ready: gallery-dl ${status.galleryDlVersion || ''}`.trim();
    }
    return status;
  }

  $('g-allow').addEventListener('click', async () => {
    // The popup may close while Chrome asks; reopening it shows the next step.
    await chrome.permissions.request({ permissions: ['nativeMessaging'] }).catch(() => false);
    refresh();
  });
  $('g-check').addEventListener('click', async () => {
    $('g-check-result').textContent = 'Checking…';
    const status = await refresh();
    $('g-check-result').textContent = status.installed
      ? ''
      : status.permission
        ? "Not found yet. Run the installer, then check again."
        : 'First allow Image Grabber to use the helper (step 1).';
  });

  // Cookie settings
  const settings = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) };
  for (const b of COOKIE_BROWSERS) $('cookiesBrowser').add(new Option(b.label, b.id));
  $('cookiesBrowser').value = settings.cookiesBrowser;
  $('galleryCookies').checked = settings.galleryCookies;
  $('galleryCookies').addEventListener('change', (e) => chrome.storage.sync.set({ galleryCookies: e.target.checked }));
  $('cookiesBrowser').addEventListener('change', (e) => chrome.storage.sync.set({ cookiesBrowser: e.target.value }));

  // Recent gallery downloads
  function stateText(job) {
    if (job.state === 'running') return `${job.files} file${job.files === 1 ? '' : 's'}…`;
    if (job.state === 'done') {
      return job.files || !job.skipped ? `${job.files} file${job.files === 1 ? '' : 's'} saved` : 'Already saved';
    }
    return job.error || job.state;
  }
  function renderJobs(jobs) {
    $('g-jobs').replaceChildren(
      ...(jobs || []).map((job) => {
        const li = document.createElement('li');
        const what = document.createElement('div');
        what.className = 'what';
        const title = document.createElement('div');
        title.className = 'title';
        title.textContent = job.title;
        title.title = job.url;
        const state = document.createElement('div');
        state.className = `state ${job.state === 'error' ? 'error' : ''}`;
        state.textContent = stateText(job);
        what.append(title, state);
        li.append(what);
        if (job.state === 'running') {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = 'Cancel';
          b.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'gallery-cancel', id: job.id }));
          li.append(b);
        } else if (job.folder) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = 'Show';
          b.title = job.folder;
          b.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'gallery-reveal', path: job.folder }));
          li.append(b);
        }
        return li;
      })
    );
    if ((jobs || []).some((j) => j.state === 'running')) $('gallery').open = true;
  }
  const { galleryJobs } = await chrome.storage.session.get('galleryJobs');
  renderJobs(galleryJobs);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes.galleryJobs) renderJobs(changes.galleryJobs.newValue);
  });

  refresh();
})();
