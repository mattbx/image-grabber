# Image Grabber

A Chrome extension for saving single images from forums and image galleries in one click.

- **⌘ Cmd + click** an image: it's saved straight to a folder inside Downloads. No menu, no dialog.
- **⌥ Option + click** an image: the full-size image opens in a new tab, right next to the page.

Both shortcuts can be changed. A small note by the cursor confirms each save.

![Cmd+click saves a thumbnail's full image, Cmd+click inside a lightbox saves without zooming, Option+click opens the full image in a new tab](docs/demo.gif)

## What it does for you

- **Saves the full-size image, not the thumbnail.** When a thumbnail links to the bigger version, it follows the link.
- **Handles image hosts.** Forum thumbnails often link to a page on pixhost, imgbox, imagebam, postimg and so on. Image Grabber loads that page in the background and finds the actual picture, instead of saving the web page as a broken "image".
- **Sees past anti-save tricks:** transparent overlays and placeholder images laid over the real photo are skipped.
- **Never saves a web page by mistake.** If what comes back is HTML, the download is cancelled and you're told why.
- **Works inside lightboxes and zoom viewers**, including ones that zoom on mouse-down, hide the picture from the mouse, or show it from a `blob:` URL. With the shortcut held, the page never sees the click, so the viewer doesn't zoom or close.
- **Works through carousels**, which often put an invisible layer or a see-through slide over the picture.
- **Picks the largest size** an image offers (`srcset`, `data-full` and similar attributes), and handles CSS background images.
- **Forum attachments** such as `attachment.php?id=123` are saved with the right extension.
- **Never overwrites.** A second `photo.jpg` becomes `photo (1).jpg`.
- Clicking an ordinary text link with ⌘ still opens it in a new tab as usual. Image Grabber only steps in over an image.

For whole galleries, use a bulk tool such as [gallery-dl](https://github.com/mikf/gallery-dl). This extension is for the one picture you're looking at.

## Install (about a minute)

1. Download the latest `image-grabber-<version>.zip` from [Releases](https://github.com/mattbx/image-grabber/releases) and unzip it, or clone this repository.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json`).
4. The settings open. Type a folder name, for example `Forums`, and press Return. Images go to `~/Downloads/Forums/`.
5. Click the puzzle-piece icon in the toolbar and pin **Image Grabber**, so switching folders is one click away.

To update, replace the folder with a newer release (or `git pull`), then click the reload arrow on the extension's card in `chrome://extensions` and reload any open tabs.

It works in other Chromium browsers too (Brave, Edge, Arc, Vivaldi). On Windows and Linux, pick Ctrl-based shortcuts in the settings.

## Settings

<img src="docs/popup-light.png" width="300" alt="Settings: folder, recent folders, shortcuts">

Click the toolbar icon:

- **Save images to:** a folder inside Downloads. Nested folders work (`Refs/Cars`). Leave it empty to save to Downloads itself. Your recent folders show as buttons, so you can switch with one click.
- **Shortcuts:** choose the key + click for saving and for opening. You can turn either off.
- **Open new tabs in the background:** stay on the page after ⌥-clicking.
- **Image hosting sites:** the sites whose pages Image Grabber reads to find the full image. Add any host your forums use, one domain per line.

## Limits

- Chrome only lets extensions save inside your Downloads folder, so the folder is always under `~/Downloads`. If you want the files somewhere else, a symlink should do it, for example `ln -s ~/Pictures/Refs ~/Downloads/Refs` (untested on every macOS version).
- Sites that put a "click to continue" page or a captcha before the image (some imagebam and imx.to pages) may only give you the thumbnail. The note by the cursor says when that happens; ⌥-click opens the host's page so you can get the image by hand.
- A few sites block downloads that don't come from their own pages (hotlink protection). Those show "Download failed".

## Privacy

No tracking, no accounts, no servers. Your settings stay in Chrome, and the only requests the extension makes go to the sites you're already browsing. See [PRIVACY.md](PRIVACY.md).

## Development

There's no build step: the extension is the plain files in `src/`.

```bash
npm test             # unit tests for the URL and naming helpers
npm run test:e2e     # loads the extension into Chromium and clicks through a fake forum page
npm run icons        # re-render icons/*.png from icons/icon.svg
npm run zip          # dist/image-grabber-<version>.zip
node scripts/demo/record.js   # re-record docs/demo.gif and the store images (needs ffmpeg)
```

The end-to-end test needs Playwright (`npm install --no-save playwright && npx playwright install chromium`).
It runs Playwright's full Chromium; set `CHROMIUM_PATH` to use a different Chromium build.

| File | Job |
| --- | --- |
| `src/content.js` | Finds the image under the click, the link around it, and the best URL |
| `src/background.js` | Checks what a link really is, downloads into the folder, opens tabs |
| `src/shared.js` | Pure helpers: shortcuts, srcset, folder names, host rules, page parsing |
| `src/popup.*` | Settings |

Found a site where it saves the wrong thing? [Open an issue](https://github.com/mattbx/image-grabber/issues) with the page link.

## Licence

[MIT](LICENSE)
