// Pure helpers shared by the content script, the background worker and the tests.
// Plain script (no modules) so Chrome can load it in every context without a build step.
(function (root) {
  'use strict';

  const DEFAULTS = {
    folder: 'Image Grabber',
    saveCombo: 'meta',
    openCombo: 'alt',
    openInBackground: false,
    recentFolders: [],
    galleryCookies: false,
    cookiesBrowser: 'chrome',
    imageHosts: [
      'pixhost.to',
      'pixhost.cc',
      'imgbox.com',
      'imagebam.com',
      'imagetwist.com',
      'imx.to',
      'postimg.cc',
      'postimages.org',
      'ibb.co',
      'imgbb.com',
      'imgur.com',
      'turboimagehost.com',
      'imagevenue.com',
      'fastpic.org',
      'pimpandhost.com',
      'vipr.im',
      'lensdump.com',
      'freeimage.host',
      'imgchest.com',
    ],
  };

  // Key combos offered in the settings. Order matters for the menu.
  const COMBOS = [
    { id: 'meta', label: '⌘ Cmd + click' },
    { id: 'alt', label: '⌥ Option + click' },
    { id: 'meta+shift', label: '⇧⌘ Shift + Cmd + click' },
    { id: 'alt+shift', label: '⇧⌥ Shift + Option + click' },
    { id: 'meta+alt', label: '⌥⌘ Option + Cmd + click' },
    { id: 'ctrl+alt', label: 'Ctrl + Alt + click (Windows/Linux)' },
    { id: 'ctrl+shift', label: 'Ctrl + Shift + click (Windows/Linux)' },
    { id: 'off', label: 'Off' },
  ];

  // Browsers gallery-dl can read cookies from (its --cookies-from-browser names).
  const COOKIE_BROWSERS = [
    { id: 'chrome', label: 'Chrome' },
    { id: 'brave', label: 'Brave' },
    { id: 'edge', label: 'Edge' },
    { id: 'vivaldi', label: 'Vivaldi' },
    { id: 'opera', label: 'Opera' },
    { id: 'chromium', label: 'Chromium' },
  ];

  const IMAGE_EXT = /\.(jpe?g|jfif|pjpeg|png|gif|webp|avif|bmp|tiff?|heic|heif|svg)$/i;

  /** True when the event's modifier keys are exactly the combo (no extras). */
  function matchesCombo(e, combo) {
    if (!combo || combo === 'off') return false;
    const want = new Set(combo.split('+'));
    return (
      !!e.metaKey === want.has('meta') &&
      !!e.altKey === want.has('alt') &&
      !!e.ctrlKey === want.has('ctrl') &&
      !!e.shiftKey === want.has('shift')
    );
  }

  function toUrl(value, base) {
    if (!value || typeof value !== 'string') return null;
    try {
      return new URL(value.trim(), base);
    } catch {
      return null;
    }
  }

  /** True when the URL's path ends in an image file extension. */
  function isImageUrl(url) {
    const u = toUrl(url);
    return !!u && IMAGE_EXT.test(decodeURIComponentSafe(u.pathname));
  }

  function decodeURIComponentSafe(s) {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  }

  /** Largest candidate in a srcset, by width (w) or density (x) descriptor. */
  function largestFromSrcset(srcset, base) {
    if (!srcset) return null;
    let best = null;
    let bestScore = -1;
    // Each candidate is "url [descriptor]", separated by commas.
    const re = /\s*(\S+?)(?:\s+([\d.]+[wxh]))?\s*(?:,|$)/gi;
    let m;
    while ((m = re.exec(srcset)) && m[0]) {
      const desc = m[2] || '1x';
      const n = parseFloat(desc);
      const score = /w$/i.test(desc) ? n : /x$/i.test(desc) ? n * 1000 : 0;
      const url = toUrl(m[1], base);
      if (url && score >= bestScore) {
        best = url.href;
        bestScore = score;
      }
    }
    return best;
  }

  /**
   * Clean a folder name typed by the user into a relative path inside Downloads.
   * Chrome rejects absolute paths, "..", and characters some file systems refuse.
   */
  function sanitizeFolder(input) {
    if (!input) return '';
    return String(input)
      .split(/[\\/]+/)
      .map((seg) =>
        seg
          // eslint-disable-next-line no-control-regex
          .replace(/[<>:"|?*\u0000-\u001f~]/g, '')
          .trim()
          .replace(/^\.+/, '')
          .replace(/[. ]+$/, '')
      )
      .filter(Boolean)
      .join('/');
  }

  /** Base name of a path or URL, without query string. */
  function baseName(path) {
    const clean = String(path || '').split(/[?#]/)[0];
    return clean.split(/[\\/]/).filter(Boolean).pop() || '';
  }

  const MIME_EXT = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/bmp': 'bmp',
    'image/tiff': 'tif',
    'image/svg+xml': 'svg',
    'image/heic': 'heic',
  };

  /** File name to save as: keep the given name, add an extension from the MIME type if it has none. */
  function fileNameFor(name, mime) {
    let n = baseName(name).replace(/[<>:"|?*\\/\u0000-\u001f]/g, '_') || 'image';
    const ext = MIME_EXT[(mime || '').split(';')[0].trim().toLowerCase()];
    if (ext && !IMAGE_EXT.test(n)) {
      // attachment.php served as image/png -> attachment.png; "photo" -> photo.png
      n = n.replace(/\.(php|aspx?|jsp|cgi|html?|do)$/i, '') + '.' + ext;
    }
    return n;
  }

  function hostMatches(url, hosts) {
    const u = toUrl(url);
    if (!u || !Array.isArray(hosts)) return false;
    const h = u.hostname.toLowerCase();
    return hosts.some((raw) => {
      const d = String(raw).trim().toLowerCase().replace(/^\*?\./, '');
      return d && (h === d || h.endsWith('.' + d));
    });
  }

  /**
   * Known thumbnail-to-full-size URL patterns, used when the link to the host's
   * page can't be followed. Returns the input unchanged when nothing matches.
   */
  function rewriteThumb(url) {
    const u = toUrl(url);
    if (!u) return url;
    let m;
    // pixhost (any domain: .to, .cc, ...):
    // t12.pixhost.to/thumbs/345/name.jpg -> img12.pixhost.to/images/345/name.jpg
    if ((m = u.hostname.match(/^t(\d+)\.(pixhost\.[a-z]+)$/i)) && u.pathname.startsWith('/thumbs/')) {
      return `${u.protocol}//img${m[1]}.${m[2]}/images/${u.pathname.slice('/thumbs/'.length)}`;
    }
    // imgbox: thumbs2.imgbox.com/ab/cd/ID_t.png -> images2.imgbox.com/ab/cd/ID_o.png
    if ((m = u.hostname.match(/^thumbs(\d*)\.imgbox\.com$/i))) {
      const path = u.pathname.replace(/_t(\.[a-z]+)$/i, '_o$1');
      return `${u.protocol}//images${m[1]}.imgbox.com${path}`;
    }
    return url;
  }

  // Selectors that mark "the" image on a single-image page. IDs are specific enough
  // to trust on any site; the rest only on sites in the image-host list.
  const STRICT_SELECTORS = [
    'img#image',
    'img#img',
    'img#main-image',
    'img#mainImage',
    'img#show_image',
    'img#full-image',
    'img#imgpreview',
    'img#iimg',
    'img#zoom',
    'img#photo',
    'img#mainPhoto',
  ];
  const HOST_SELECTORS = [
    'img.image-img',
    'img.pic',
    'img.centred',
    'img.main-image',
    '#imageContainer img',
    '#image-viewer-container img',
    '.main-image img',
    'img[itemprop="contentUrl"]',
    'img[itemprop="image"]',
  ];

  function imgUrlFromParsed(img, pageUrl) {
    const fromSet = largestFromSrcset(img.getAttribute('srcset'), pageUrl);
    if (fromSet) return fromSet;
    for (const attr of ['data-full', 'data-original', 'data-src', 'src']) {
      const u = toUrl(img.getAttribute(attr), pageUrl);
      if (u && /^https?:$/.test(u.protocol)) return u.href;
    }
    return null;
  }

  /**
   * Find the full-size image on a fetched HTML page (an image host's "show" page).
   * `doc` is a parsed Document; relative URLs are resolved against `pageUrl`.
   * Returns null when the page doesn't look like a single-image page.
   */
  function extractFromDoc(doc, pageUrl, { knownHost = false } = {}) {
    const selectors = knownHost ? STRICT_SELECTORS.concat(HOST_SELECTORS) : STRICT_SELECTORS;
    for (const sel of selectors) {
      const img = doc.querySelector(sel);
      const url = img && imgUrlFromParsed(img, pageUrl);
      if (url) return url;
    }
    if (!knownHost) return null;
    for (const sel of [
      'meta[property="og:image"]',
      'meta[name="og:image"]',
      'meta[name="twitter:image"]',
      'meta[property="twitter:image"]',
    ]) {
      const el = doc.querySelector(sel);
      const u = el && toUrl(el.getAttribute('content'), pageUrl);
      if (u && /^https?:$/.test(u.protocol)) {
        if (/(^|\.)imgur\.com$/i.test(u.hostname)) u.search = ''; // imgur adds ?fb
        return u.href;
      }
    }
    const rel = doc.querySelector('link[rel="image_src"]');
    const relUrl = rel && toUrl(rel.getAttribute('href'), pageUrl);
    if (relUrl) return relUrl.href;
    // Last resort: the biggest image the page declares a size for.
    let best = null;
    let bestArea = 200 * 200;
    for (const img of doc.querySelectorAll('img[width][height]')) {
      const area = parseInt(img.getAttribute('width'), 10) * parseInt(img.getAttribute('height'), 10);
      if (area > bestArea) {
        const u = imgUrlFromParsed(img, pageUrl);
        if (u) {
          best = u;
          bestArea = area;
        }
      }
    }
    return best;
  }

  /**
   * True for images that are probably not the photo: transparent overlays and
   * placeholders sites put on top of (or in place of) the real picture, such as
   * SVGs, inline data: images and tiny GIFs.
   */
  function isDecoySrc(src, naturalWidth = 0, naturalHeight = 0) {
    if (!src) return true;
    if (/^data:image\/(svg|gif)/i.test(src)) return true;
    if (/^data:/i.test(src) && src.length < 2000) return true;
    const u = toUrl(src);
    if (u && /\.svg$/i.test(u.pathname)) return true;
    if (naturalWidth > 0 && naturalWidth <= 2 && naturalHeight <= 2) return true;
    return false;
  }

  const api = {
    isDecoySrc,
    DEFAULTS,
    COMBOS,
    COOKIE_BROWSERS,
    matchesCombo,
    isImageUrl,
    largestFromSrcset,
    sanitizeFolder,
    baseName,
    fileNameFor,
    hostMatches,
    rewriteThumb,
    extractFromDoc,
    toUrl,
  };
  root.ImageGrab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
