/* global ImageGrab */
// Content script: finds the image under a modifier-click and asks the
// background worker to save it or open it in a new tab.
(function () {
  'use strict';
  if (window.__imageGrabLoaded) return;
  window.__imageGrabLoaded = true;

  const {
    DEFAULTS,
    matchesCombo,
    isImageUrl,
    largestFromSrcset,
    hostMatches,
    rewriteThumb,
    extractFromDoc,
    toUrl,
    isDecoySrc,
  } = ImageGrab;

  let settings = { ...DEFAULTS };
  chrome.storage.sync.get(DEFAULTS).then((s) => (settings = { ...DEFAULTS, ...s }));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [k, { newValue }] of Object.entries(changes)) settings[k] = newValue;
  });

  // Window capture listeners run before any page handler. Lightboxes and zoom
  // viewers often act on pointerdown/mousedown, not click, so with a shortcut held
  // we take the whole gesture: the page sees none of it, and the image we act on
  // is the one under the cursor at the press, before the page can swap it.
  let gesture = null; // { action, hit, x, y, done }
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('mousedown', onDown, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('mouseup', onUp, true);
  window.addEventListener('click', onClick, true);
  window.addEventListener('dblclick', swallowIfOurs, true);

  function actionFor(e) {
    if (e.button !== 0 || !e.isTrusted) return null;
    if (matchesCombo(e, settings.saveCombo)) return 'save';
    if (matchesCombo(e, settings.openCombo)) return 'open';
    return null;
  }

  function swallow(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function swallowIfOurs(e) {
    if (gesture) swallow(e);
  }

  function onDown(e) {
    const action = actionFor(e);
    if (e.type === 'pointerdown' || !gesture) {
      // A new press: decide whether it's ours.
      const hit = action && findImage(e);
      gesture = hit ? { action, hit, x: e.clientX, y: e.clientY, done: false } : null;
    }
    if (!gesture) return;
    if (e.type === 'pointerdown') {
      e.stopImmediatePropagation(); // keep the default so mouse events and click still follow
    } else {
      swallow(e); // no text selection, image drag or focus change
    }
  }

  function onUp(e) {
    if (!gesture || e.button !== 0) return;
    swallow(e);
    run();
  }

  function onClick(e) {
    if (gesture) {
      swallow(e);
      run();
      gesture = null;
      return;
    }
    // Clicks that arrive without our press (e.g. from assistive tech).
    const action = actionFor(e);
    const hit = action && findImage(e);
    if (!hit) return; // not on an image: let Chrome do its normal thing
    swallow(e);
    handle(action, hit, e.clientX, e.clientY);
  }

  function run() {
    if (!gesture || gesture.done) return;
    gesture.done = true;
    const g = gesture;
    handle(g.action, g.hit, g.x, g.y);
    // If no click follows (some pages cancel it), forget the gesture shortly.
    setTimeout(() => {
      if (gesture === g) gesture = null;
    }, 600);
  }

  // --- Which image was clicked? -------------------------------------------------

  const MIN_IMG = 24; // ignore icons, spacers and tracking pixels
  const MIN_BG = 48;
  const TOAST_HOST = 'image-grab-toast-host';

  /** Elements under the point, top first, looking inside open shadow roots. */
  function stackAt(x, y) {
    const out = [];
    const seen = new Set();
    const visit = (root, depth) => {
      for (const el of root.elementsFromPoint(x, y)) {
        if (seen.has(el) || el.id === TOAST_HOST) continue;
        if (el.shadowRoot && depth < 4) visit(el.shadowRoot, depth + 1);
        if (!seen.has(el)) {
          seen.add(el);
          out.push(el);
        }
      }
    };
    visit(document, 0);
    return out;
  }

  function parentOf(el) {
    return el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);
  }

  function containsPoint(el, x, y, min) {
    const r = el.getBoundingClientRect();
    return r.width >= min && r.height >= min && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  /** Visible to the eye: not hidden, and neither it nor a container is see-through (inactive carousel slides). */
  function isVisible(el) {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    for (let a = el, n = 0; a && a !== document.body && n < 12; a = parentOf(a), n++) {
      if (parseFloat(getComputedStyle(a).opacity) <= 0.05) return false;
    }
    return true;
  }

  function bgUrl(el) {
    const bg = getComputedStyle(el).backgroundImage;
    const m = bg && bg !== 'none' && bg.match(/url\((['"]?)(.*?)\1\)/);
    const u = m && toUrl(m[2], document.baseURI);
    return u ? u.href : null;
  }

  function imgHit(el, targetLink) {
    return { kind: 'img', el, link: usableLink(el.closest('a[href]') || targetLink) };
  }

  function findImage(e) {
    const x = e.clientX;
    const y = e.clientY;
    const target = e.target instanceof Element ? e.target : null;
    // A plain text link wins over any picture behind it.
    const targetLink = target && target.closest('a[href]');
    if (targetLink && !(target instanceof HTMLImageElement) && !targetLink.querySelector('img')) {
      if (targetLink.textContent.trim()) return null;
    }

    // 1. An <img> the browser hit-tests at this point. elementsFromPoint sees
    //    through transparent overlays that carousels and lightboxes put on top.
    //    Transparent overlays and placeholders (decoys) are skipped for now: the
    //    real photo is usually right underneath.
    const stack = stackAt(x, y);
    let decoy = null;
    for (const el of stack) {
      if (el instanceof HTMLImageElement && isVisible(el)) {
        const r = el.getBoundingClientRect();
        if ((r.width >= MIN_IMG && r.height >= MIN_IMG) || el.naturalWidth >= 200) {
          if (isDecoy(el)) {
            decoy = decoy || el;
            continue;
          }
          return imgHit(el, targetLink);
        }
      }
    }

    // 2. Images the hit test skips (pointer-events: none, common in zoom viewers):
    //    any visible image covering the point, preferring the one whose container
    //    is highest in the stack, then the biggest.
    const rank = new Map(stack.map((el, i) => [el, i]));
    const rankOf = (el) => {
      for (let a = parentOf(el); a; a = parentOf(a)) if (rank.has(a)) return rank.get(a);
      return Infinity;
    };
    let best = null;
    let bestRank = Infinity;
    let bestArea = 0;
    const consider = (el, kind, url) => {
      if (!containsPoint(el, x, y, kind === 'img' ? MIN_IMG : MIN_BG) || !isVisible(el)) return;
      if (kind === 'img' && isDecoy(el)) return;
      const r = rankOf(el);
      if (r === Infinity) return;
      const rect = el.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (r < bestRank || (r === bestRank && area > bestArea)) {
        best = { kind, el, url };
        bestRank = r;
        bestArea = area;
      }
    };
    const roots = [document];
    for (const el of stack) if (el.shadowRoot) roots.push(el.shadowRoot);
    for (const root of roots) for (const img of root.querySelectorAll('img')) consider(img, 'img');
    if (best) return imgHit(best.el, targetLink);

    // 3. CSS background images: on the stack, then hidden from hit testing inside
    //    the topmost layers.
    for (const el of stack) {
      if (el === document.body || el === document.documentElement) break;
      const url = bgUrl(el);
      if (url && containsPoint(el, x, y, MIN_BG)) {
        return { kind: 'bg', el, url, link: usableLink(el.closest('a[href]') || targetLink) };
      }
    }
    const top = stack.filter((el) => el !== document.body && el !== document.documentElement).slice(0, 3);
    for (const layer of top) {
      let n = 0;
      for (const el of layer.querySelectorAll('*')) {
        if (++n > 1500) break;
        const url = bgUrl(el);
        if (url) consider(el, 'bg', url);
      }
    }
    if (best) return { kind: 'bg', el: best.el, url: best.url, link: usableLink(best.el.closest('a[href]') || targetLink) };

    // 4. Only a decoy here: it may still link to the photo, or be the image itself.
    if (decoy) return imgHit(decoy, targetLink);
    return null;
  }

  /** A transparent overlay or placeholder that doesn't offer a real image anywhere. */
  function isDecoy(img) {
    if (!isDecoySrc(img.currentSrc || img.src, img.naturalWidth, img.naturalHeight)) return false;
    const offered = bestFromElement({ kind: 'img', el: img });
    return !offered || isDecoySrc(offered);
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
    const isPlaceholder = !current || isDecoySrc(current, img.naturalWidth, img.naturalHeight);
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
      let downloadUrl = url;
      let nameHint;
      if (/^(blob|data):/.test(url)) {
        // In-page images: read the bytes here (the page's blob: URLs only work in the page).
        if (url.startsWith('blob:')) downloadUrl = await blobToDataUrl(await (await fetch(url)).blob());
        nameHint = nameFor(hit);
      }
      const r = await chrome.runtime.sendMessage({ type: 'download', url: downloadUrl, nameHint, toastId: toast.id, note });
      if (!r || !r.ok) throw new Error(r && r.error ? r.error : 'Download failed');
      // The background worker reports completion through a 'toast' message.
    } catch (err) {
      toast.set('error', err && err.message ? err.message : String(err));
    }
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Couldn't read this image"));
      reader.readAsDataURL(blob);
    });
  }

  /** A file name for images that have no URL of their own. */
  function nameFor(hit) {
    const text = (hit.el && (hit.el.getAttribute('alt') || hit.el.getAttribute('title'))) || '';
    const clean = text.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    return clean || `image-${stamp}`;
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
      .t{position:fixed;max-width:320px;padding:6px 10px;border-radius:18px;font:500 12px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
         color:#fff;background:rgba(28,28,30,.92);box-shadow:0 4px 14px rgba(0,0,0,.3);transform:translate(12px,12px);
         white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .25s}
      .ok{background:rgba(22,128,84,.95)} .warn{background:rgba(214,88,3,.95)} .error{background:rgba(210,51,83,.95)}
      @media (prefers-color-scheme:dark){.ok{background:rgba(22,128,61,.95)} .warn{background:rgba(180,110,0,.95)} .error{background:rgba(190,30,45,.95)}}
      .gone{opacity:0}
    </style>`;
    (document.body || document.documentElement).appendChild(host);
    return root;
  }

  function showToast(x, y, text, fixedId) {
    const id = fixedId || `${Date.now()}-${++toastSeq}`;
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
        const wait = state === 'busy' ? 10 * 60 * 1000 : state === 'error' || state === 'warn' ? 4000 : 1800;
        timer = setTimeout(dismiss, wait);
      },
    };
    toasts.set(id, t);
    return t;
  }

  chrome.runtime.onMessage.addListener((msg) => {
    // Gallery downloads (from the right-click menu): a note in the bottom corner.
    if (msg && msg.type === 'toast-open' && window === window.top) {
      showToast(window.innerWidth, window.innerHeight, msg.text, msg.toastId).set('busy', msg.text);
      return;
    }
    if (msg && msg.type === 'toast') {
      const t = toasts.get(msg.toastId);
      if (t) t.set(msg.state, msg.text);
    }
  });
})();
