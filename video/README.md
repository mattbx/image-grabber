# Image Grabber demo video

The README's `docs/demo.gif` and the portfolio cut `docs/demo.mp4`, made with
[Remotion](https://www.remotion.dev). Everything is drawn in React: a simplified browser, the popup
(`src/parts/Popup.tsx`, matching `src/popup.html`), toasts and a Finder window. No real sites or images.

```bash
npm install
npm run dev       # Remotion Studio: the full video and each scene
npm run render    # out/image-grabber-demo.mp4 (1920x1080, 30fps)
npm run gif       # docs/demo.gif (800px, 15fps, needs ffmpeg) and docs/demo.mp4
npm run store     # docs/store/screenshot-1..3.png (Chrome Web Store, 1280x800)
```

If Remotion can't download its own Chrome, add `--browser-executable=/path/to/chromium`.

| File | Job |
| --- | --- |
| `src/DemoVideo.tsx` | The scenes in order, with fades |
| `src/scenes/` | Intro, PickFolder (toolbar + chips), SaveImages (Cmd+click x3), Outro, StoreShot (store screenshots) |
| `src/parts/` | Browser, Page, Popup, Toast, FolderWindow, Caption, Cursor, Logo, Photo |
| `src/theme.ts` | Colours from the popup's design, easing, layout positions |
| `src/motion.ts` | Tweens, keyframes, the camera |
