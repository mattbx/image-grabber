# Publishing to the Chrome Web Store

Everything needed for the listing, ready to paste. Publishing needs a Chrome Web Store
developer account (a one-time US$5 fee) and is done by the account owner at
https://chrome.google.com/webstore/devconsole. Google reviews each version, usually within a few days.

## Package

```bash
npm run zip -- --store     # dist/image-grabber-<version>-store.zip (without the helper folder)
```

Upload that zip. Bump `version` in `manifest.json` (and `package.json`) for every new upload.

The same zip goes on GitHub: update `.github/release-notes.md`, then Actions → **Release** → **Run workflow**.

## Store listing

**Name:** Image Grabber
(Other extensions use similar names. If review or search is a problem, consider a more distinctive one.)

**Summary** (132 characters max):
Cmd+click any image to save it to a folder in Downloads. Option+click to open the full-size image in a new tab.

**Category:** Tools (or Photos)

**Description:**

Save images from forums and galleries in one click, without right-click, Save As and OK.

• ⌘ Cmd + click an image: it's saved straight into a folder inside Downloads.
• ⌥ Option + click an image: the full-size image opens in a new tab.

Built for forums and image galleries:
• Saves the full-size image behind a thumbnail, not the thumbnail.
• Follows thumbnails that link to image hosting sites (pixhost, imgbox, imagebam, postimg and more) and finds the real picture, instead of saving the web page.
• Works inside lightboxes and zoom viewers, through carousel overlays, and with lazy-loaded and high-resolution images.
• Never saves a web page as a broken image, and never overwrites a file.

Pick the folder once, switch between recent folders with one click, and choose your own shortcuts. On Windows and Linux, set Ctrl-based shortcuts in the settings.

Open source, no tracking, no accounts: https://github.com/mattbx/image-grabber

**Images** (in `docs/store/`: screenshots 1-3 come from the demo video's parts, `cd video && npm run store`; screenshot 4 and the promo tile from `node scripts/demo/record.js`):
- Screenshots (1280×800): `screenshot-1.png` to `screenshot-4.png`
- Small promo tile (440×280): `promo-small-440x280.png`
- Store icon (128×128): `icons/icon128.png`

## Privacy tab

**Single purpose:**
Save or open the image under the cursor with a keyboard shortcut and a click.

**Permission justifications:**
- `downloads`: saves the clicked image into the folder the user chose inside Downloads, and names the file.
- `storage`: keeps the user's settings (folder, recent folders, shortcuts, list of image hosting sites).
- `contextMenus`: adds "Download gallery with gallery-dl" to the right-click menu, only after the user has set up the optional gallery helper.
- `nativeMessaging` (optional, requested only when the user sets up gallery downloads): talks to the user's locally installed helper, which runs the open-source gallery-dl program on the address the user right-clicked.
- Host permission (`<all_urls>`) and content script on all sites: the shortcut has to work on whatever forum or gallery the user is reading. When a thumbnail links to another page, such as an image host, the extension loads that page to find the full-size image, which needs access to that site.

**Remote code:** No, all code is in the package.

**Data usage:** the extension does not collect any of the listed data types. Tick the three certifications (no selling, no unrelated use, no creditworthiness use).

**Privacy policy URL:** https://github.com/mattbx/image-grabber/blob/main/PRIVACY.md
