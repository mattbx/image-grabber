import React from "react";
import { useCurrentFrame } from "remotion";
import { EXT_ICON, POPUP } from "../theme";
import { keyframes, press, tween } from "../motion";
import { Browser } from "../parts/Browser";
import { Page } from "../parts/Page";
import { Popup } from "../parts/Popup";
import { Stage } from "../parts/Stage";
import { Caption } from "../parts/Caption";

// Where the "Wallpapers" chip sits in window coordinates.
export const CHIP = { x: POPUP.x + 152, y: POPUP.y + 163 };
const CLICK_ICON = 32;
const CLICK_CHIP = 72;
const CLICK_AWAY = 116;

// Open Image Grabber from the toolbar and pick a recent folder.
export const PickFolder: React.FC = () => {
  const f = useCurrentFrame();
  const cam = keyframes(f, [
    { f: 0, x: 960, y: 540, s: 1 },
    { f: 33, x: 960, y: 540, s: 1 },
    { f: 58, x: 1200, y: 440, s: 1.75 },
    { f: 112, x: 1200, y: 440, s: 1.75 },
    { f: 138, x: 960, y: 540, s: 1 },
  ]);
  const cur = keyframes(f, [
    { f: 0, x: 760, y: 640, o: 0 },
    { f: 6, x: 760, y: 640, o: 1 },
    { f: 29, x: EXT_ICON.x + 2, y: EXT_ICON.y + 4, o: 1 },
    { f: 48, x: EXT_ICON.x + 2, y: EXT_ICON.y + 4, o: 1 },
    { f: 69, x: CHIP.x, y: CHIP.y, o: 1 },
    { f: 94, x: CHIP.x, y: CHIP.y, o: 1 },
    { f: 113, x: 760, y: 150, o: 1 },
  ]);
  const clickPress = press(f, CLICK_ICON) + press(f, CLICK_CHIP) + press(f, CLICK_AWAY);
  const open = tween(f, CLICK_ICON + 1, CLICK_ICON + 10) * (1 - tween(f, CLICK_AWAY + 1, CLICK_AWAY + 8));
  const pick = tween(f, CLICK_CHIP + 1, CLICK_CHIP + 7);
  const saved = tween(f, CLICK_CHIP + 5, CLICK_CHIP + 11) * (1 - tween(f, CLICK_CHIP + 32, CLICK_CHIP + 38));
  const caption = tween(f, 38, 48) * (1 - tween(f, 108, 116));

  return (
    <Stage
      cam={cam}
      cursor={{ ...cur, press: clickPress }}
      world={
        <Browser page={<Page />} downloads={0} extensionActive={open}>
          <div
            style={{
              position: "absolute",
              left: POPUP.x,
              top: POPUP.y,
              opacity: open,
              scale: String(0.96 + 0.04 * open),
              transformOrigin: "100% 0",
            }}
          >
            <Popup pick={pick} saved={saved} />
          </div>
        </Browser>
      }
      overlay={<Caption t={caption}>Pick a folder once</Caption>}
    />
  );
};
