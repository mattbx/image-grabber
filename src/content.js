/* global ImageGrab */
// Content script: finds the image under a modifier-click and asks the
// background worker to save it or open it in a new tab.
(function () {
  'use strict';
  if (window.__imageGrabLoaded) return;
  window.__imageGrabLoaded = true;

  const { DEFAULTS, matchesCombo, isImageUrl, largestFromSrcset, hostMatches, rewriteThumb, extractFromDoc, toUrl } =
    ImageGrab;

  let settings = { ...DEFAULTS };
  chrome.storage.sync.get(DEFAULTS).then((s) => (settings = { ...DEFAULTS, ...s }));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [k, { newValue }] of Object.entries(changes)) settings[k] = newValue;
  });

  // Window capture listeners run before any page handler, so the page never sees the click.
  window.addEventListener('click', onClick, true);

  function onClick(e) {
    if (e.button !== 0 || !e.isTrusted) return;
    const action = matchesCombo(e, settings.saveCombo)
      ? 'save'
      : matchesCombo(e, settings.openCombo)
        ? 'open'
        : null;
    if (!action) return;
    const hit = findImage(e);
    if (!hit) return; // not on an image: let Chrome do its normal thing
    e.preventDefault();
    e.stopImmediatePropagation();
    handle(action, hit, e.clientX, e.clientY);
  }

  // --- Which image was clicked? -------------------------------------------------

  const MIN_IMG = 24; // ignore icons, spacers and tracking pixels
  const MIN_BG = 48;

  function findImage(e) {
    const target = e.target instanceof Element ? e.target : null;
    // A plain text link wins over any picture behind it.
    const targetLink = target && target.closest('a[href]');
    if (targetLink && !(target instanceof HTMLImageElement) && !targetLink.querySelector('img')) {
      if (targetLink.textContent.trim()) return null;
    }

    // elementsFromPoint sees through transparent overlays that carousels and lightboxes put over the picture.
    const stack = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of stack) {
      if (el.id === 'image-grab-toast-host') continue;
      if (el instanceof HTMLImageElement) {
        const r = el.getBoundingClientRect();
        if ((r.width >= MIN_IMG && r.height >= MIN_IMG) || el.naturalWidth >= 200) {
          return { kind: 'img', el, link: usableLink(el.closest('a[href]') || targetLink) };
        }
      }
    }
    for (const el of stack) {
      if (el === document.body || el === document.documentElement) break;
      const bg = getComputedStyle(el).backgroundImage;
      const m = bg && bg.match(/url\((['"]?)(.*?)\1\)/);
      if (!m) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= MIN_BG && r.height >= MIN_BG) {
        const url = toUrl(m[2], document.baseURI);
        if (url) return { kind: 'bg', el, url: url.href, link: usableLink(el.closest('a[href]') || targetLink) };
      }
    }
    return null;
  }

  function usableLink(a) {
    if (!a) return null;
    const u = toUrl(a.getAttribute('href'), document.baseURI);
    if (!u || !/^https?:$/.test(u.protocol)) return null;
    const here = new URL(location.href);
    if (u.origin === here.origin && u.pathname === here.pathname && u.search === here.search) return null; // #anchor
    return u.href;
  }

  // Attributes galleries and lazy-loaders use for the bigger version.
  const FULL_ATTRS = [
    'data-full',
    'data-full-url',
    'data-fullsrc',
    'data-src-full',
    'data-original',
    'data-zoom-image',
    'data-zoom-src',
    'data-large',
    'data-large-file',
    'data-orig-file',
    'data-hires',
    'data-big',
    'data-lb-src',
    'data-url',
  ];

  /** Best URL the element itself offers, before following any link. */
  function bestFromElement(hit) {
    if (hit.kind === 'bg') return hit.url;
    const img = hit.el;
    for (const attr of FULL_ATTRS) {
      const v = img.getAttribute(attr);
      if (v && isImageUrl(toUrl(v, document.baseURI)?.href)) return toUrl(v, document.baseURI).href;
    }
    const sets = [img.getAttribute('srcset'), img.getAttribute('data-srcset')];
    const picture = img.closest('picture');
    if (picture) for (const s of picture.querySelectorAll('source')) sets.push(s.getAttribute('srcset'));
    let best = null;
    for (const s of sets) {
      const u = largestFromSrcset(s, document.baseURI);
      if (u) {
        best = u;
        break;
      }
    }
    if (best) return best;
    const current = img.currentSrc || img.src;
    const lazy = toUrl(img.getAttribute('data-src') || img.getAttribute('data-lazy-src'), document.baseURI);
    const isPlaceholder = !current || /^data:/.test(current) || (img.naturalWidth > 0 && img.naturalWidth <= 2);
    if (lazy && isPlaceholder) return lazy.href;
    return current || (lazy && lazy.href) || null;
  }

  /**
   * Resolve the full-size image. Returns { url, note, fallbackPage }.
   * A link around the thumbnail usually points at the full image, either
   * directly, through a script (attachment.php?id=1), or via an image host's page.
   */
  async function resolveBest(hit) {
    const own = bestFromElement(hit);
    const link = hit.link;
    if (link && link !== own) {
      // Always ask the server what the link really is: a URL ending in .jpg can
      // still be a web page (pixhost.to/show/1/a.jpg), and attachment.php can be an image.
      const r = await chrome.runtime.sendMessage({ type: 'probe', url: link });
      if (r && r.kind === 'image') return { url: r.url };
      if (r && r.kind === 'error' && isImageUrl(link) && !hostMatches(link, settings.imageHosts)) {
        return { url: link }; // the probe was refused (e.g. hotlink rules); a download may still work
      }
      if (r && r.kind === 'html') {
        const knownHost = hostMatches(r.url, settings.imageHosts) || hostMatches(link, settings.imageHosts);
        const doc = new DOMParser().parseFromString(r.html, 'text/html');
        const found = extractFromDoc(doc, r.url, { knownHost });
        if (found) return { url: found };
        if (knownHost) {
          const rewritten = own && rewriteThumb(own);
          if (rewritten && rewritten !== own) return { url: rewritten };
          return { url: own, note: 'thumbnail only, full size not found', fallbackPage: link };
        }
      }
    }
    if (!own) return { url: null };
    return { url: rewriteThumb(own) };
  }

  async function handle(action, hit, x, y) {
    const toast = showToast(x, y, action === 'save' ? 'Saving…' : 'Opening…');
    try {
      const { url, note, fallbackPage } = await resolveBest(hit);
      if (action === 'open') {
        const target = fallbackPage || url;
        if (!target) throw new Error('No image found here');
        const r = await chrome.runtime.sendMessage({ type: 'open', url: target });
        if (!r || !r.ok) throw new Error(r && r.error ? r.error : 'Could not open a tab');
        toast.set('ok', fallbackPage ? 'Opened the image page' : 'Opened in new tab');
        return;
      }
      if (!url) throw new Error('No image found here');
      if (/^blob:/.test(url)) throw new Error("This image can't be saved (blob URL)");
      const r = await chrome.runtime.sendMessage({ type: 'download', url, toastId: toast.id, note });
      if (!r || !r.ok) throw new Error(r && r.error ? r.error : 'Download failed');
      // The background worker reports completion through a 'toast' message.
    } catch (err) {
      toast.set('error', err && err.message ? err.message : String(err));
    }
  }

  // --- Toast ------------------------------------------------------------------

  const toasts = new Map();
  let toastSeq = 0;
  let host = null;

  function toastRoot() {
    if (host && host.isConnected) return host.shadowRoot;
    host = document.createElement('div');
    host.id = 'image-grab-toast-host';
    host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .t{position:fixed;max-width:320px;padding:6px 10px;border-radius:8px;font:500 12px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
         color:#fff;background:rgba(28,28,30,.92);box-shadow:0 4px 14px rgba(0,0,0,.3);transform:translate(12px,12px);
         white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .25s}
      .ok{background:rgba(22,128,61,.95)} .warn{background:rgba(180,110,0,.95)} .error{background:rgba(190,30,45,.95)}
      .gone{opacity:0}
    </style>`;
    (document.body || document.documentElement).appendChild(host);
    return root;
  }

  function showToast(x, y, text) {
    const id = `${Date.now()}-${++toastSeq}`;
    const el = document.createElement('div');
    el.className = 't';
    el.textContent = text;
    el.style.left = `${Math.min(x, window.innerWidth - 200)}px`;
    el.style.top = `${Math.min(y, window.innerHeight - 40)}px`;
    toastRoot().appendChild(el);
    let timer = setTimeout(() => dismiss(), 30000);
    function dismiss() {
      el.classList.add('gone');
      setTimeout(() => el.remove(), 300);
      toasts.delete(id);
    }
    const t = {
      id,
      set(state, msg) {
        el.className = `t ${state}`;
        el.textContent = msg;
        clearTimeout(timer);
        timer = setTimeout(dismiss, state === 'error' || state === 'warn' ? 4000 : 1800);
      },
    };
    toasts.set(id, t);
    return t;
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'toast') {
      const t = toasts.get(msg.toastId);
      if (t) t.set(msg.state, msg.text);
    }
  });
})();
