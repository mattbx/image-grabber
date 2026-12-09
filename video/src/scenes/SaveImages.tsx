import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { photoCenter } from "../theme";
import { keyframes, press, tween } from "../motion";
import { Browser } from "../parts/Browser";
import { Page } from "../parts/Page";
import { PHOTOS } from "../parts/Photo";
import { Stage } from "../parts/Stage";
import { Toast } from "../parts/Toast";
import { Caption, Key } from "../parts/Caption";
import { FolderWindow } from "../parts/FolderWindow";

const CLICKS = [44, 104, 164];
const SAVED_AFTER = 16; // frames from click to "Saved"

// Cmd+click three images; each lands in Downloads/Wallpapers.
export const SaveImages: React.FC = () => {
  const f = useCurrentFrame();
  const target = (i: number) => {
    const c = photoCenter(i);
    return { x: c.x + 30, y: c.y + 10 };
  };
  const cam = keyframes(f, [
    { f: 0, x: 960, y: 540, s: 1 },
    { f: 8, x: 960, y: 540, s: 1 },
    { f: 40, x: 950, y: 440, s: 1.4 },
    { f: 205, x: 950, y: 440, s: 1.4 },
    { f: 240, x: 960, y: 540, s: 1 },
  ]);
  const cur = keyframes(f, [
    { f: 0, x: 760, y: 150, o: 1 },
    { f: 38, ...target(0), o: 1 },
    { f: 76, ...target(0), o: 1 },
    { f: 100, ...target(1), o: 1 },
    { f: 136, ...target(1), o: 1 },
    { f: 160, ...target(2), o: 1 },
    { f: 210, ...target(2), o: 1 },
    { f: 240, x: 1010, y: 720, o: 0 },
  ]);
  const clickPress = CLICKS.reduce((s, c) => s + press(f, c), 0);
  const savedCount = CLICKS.filter((c) => f >= c + SAVED_AFTER).length;
  const lastSave = [...CLICKS].reverse().find((c) => f >= c + SAVED_AFTER);
  const pulse = lastSave === undefined ? 0 : interpolate(f, [lastSave + SAVED_AFTER, lastSave + SAVED_AFTER + 18], [0.01, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const caption = tween(f, 10, 26) * (1 - tween(f, 196, 210));
  const caption2 = tween(f, 262, 278);
  const folder = tween(f, 236, 266);

  return (
    <Stage
      cam={cam}
      cursor={{ ...cur, press: clickPress }}
      world={
        <Browser
          page={<Page pressed={[0, 1, 2].map((i) => press(f, CLICKS[i]))} />}
          downloads={savedCount}
          downloadsPulse={pulse >= 1 ? 0 : pulse}
        >
          {CLICKS.map((c, i) => {
            const t = target(i);
            const vis = tween(f, c + 2, c + 8) * (1 - tween(f, c + 48, c + 58));
            const ok = f >= c + SAVED_AFTER;
            return (
              <div key={i} style={{ position: "absolute", left: t.x + 18, top: t.y + 22, opacity: vis, translate: `0 ${(1 - vis) * 6}px` }}>
                <Toast ok={ok} text={ok ? `Saved ${PHOTOS[i].name}` : "Saving…"} />
              </div>
            );
          })}
        </Browser>
      }
      overlay={
        <>
          <div style={{ position: "absolute", left: 485, top: 330, opacity: folder, scale: "1.25", transformOrigin: "0 0", translate: `0 ${(1 - folder) * 80}px` }}>
            <FolderWindow items={[0, 1, 2].map((i) => tween(f, 262 + i * 7, 276 + i * 7))} />
          </div>
          <Caption t={caption}>
            <Key>⌘</Key> + click to save
          </Caption>
          <Caption t={caption2}>Saved to Downloads/Wallpapers</Caption>
        </>
      }
    />
  );
};
