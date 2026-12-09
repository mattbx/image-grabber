/* global ImageGrab */
(async function () {
  'use strict';
  const { DEFAULTS, COMBOS, sanitizeFolder } = ImageGrab;
  const $ = (id) => document.getElementById(id);
  const MAX_RECENT = 8;

  let settings = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) };

  function flash(text) {
    $('status').textContent = text;
    clearTimeout(flash.t);
    flash.t = setTimeout(() => ($('status').textContent = ''), 2000);
  }

  async function save(patch, message = 'Saved') {
    settings = { ...settings, ...patch };
    await chrome.storage.sync.set(patch);
    flash(message);
  }

  // --- Folder -------------------------------------------------------------------

  function renderFolder() {
    $('folder').value = settings.folder;
    $('folder-hint').textContent = `Images go to ~/Downloads/${settings.folder ? settings.folder + '/' : ''}`;
    const recent = settings.recentFolders;
    $('recent').replaceChildren(...settings.recentFolders.map((f) => new Option(f)));
    $('recent-chips').replaceChildren(
      ...recent.map((f) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = f;
        b.setAttribute('aria-pressed', String(f === settings.folder));
        b.title = `Save to Downloads/${f}`;
        b.addEventListener('click', () => setFolder(f));
        return b;
      })
    );
  }

  async function setFolder(raw) {
    const folder = sanitizeFolder(raw);
    // A folder already in the list keeps its place; a new one goes first.
    const recentFolders = settings.recentFolders.includes(folder)
      ? settings.recentFolders
      : [folder, ...settings.recentFolders].filter(Boolean).slice(0, MAX_RECENT);
    await save({ folder, recentFolders }, folder ? `Saving to Downloads/${folder}` : 'Saving to Downloads');
    renderFolder();
  }

  $('folder-form').addEventListener('submit', (e) => {
    e.preventDefault();
    setFolder($('folder').value);
  });
  $('folder').addEventListener('change', () => setFolder($('folder').value));

  // --- Shortcuts -------------------------------------------------------------------

  for (const id of ['saveCombo', 'openCombo']) {
    const sel = $(id);
    for (const c of COMBOS) sel.add(new Option(c.label, c.id));
    sel.value = settings[id];
    sel.addEventListener('change', async () => {
      const other = id === 'saveCombo' ? 'openCombo' : 'saveCombo';
      const clash = sel.value !== 'off' && sel.value === $(other).value;
      $('combo-error').hidden = !clash;
      if (clash) {
        sel.value = settings[id];
        return;
      }
      await save({ [id]: sel.value });
    });
  }
  $('openInBackground').checked = settings.openInBackground;
  $('openInBackground').addEventListener('change', (e) => save({ openInBackground: e.target.checked }));

  // --- Image hosts -------------------------------------------------------------------

  function renderHosts() {
    $('imageHosts').value = settings.imageHosts.join('\n');
  }
  $('imageHosts').addEventListener('change', (e) => {
    const imageHosts = e.target.value
      .split(/[\s,]+/)
      .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
      .filter(Boolean);
    save({ imageHosts: [...new Set(imageHosts)] });
  });
  $('reset-hosts').addEventListener('click', async () => {
    await save({ imageHosts: DEFAULTS.imageHosts }, 'Restored the built-in list');
    renderHosts();
  });

  renderFolder();
  renderHosts();
})();
