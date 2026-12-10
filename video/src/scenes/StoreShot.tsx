import React from "react";
import { AbsoluteFill } from "remotion";
import { C, WIN, fontFamily, photoCenter } from "../theme";
import { Browser } from "../parts/Browser";
import { Page } from "../parts/Page";
import { Photo, PHOTOS } from "../parts/Photo";
import { Toast } from "../parts/Toast";
import { Cursor } from "../parts/Cursor";

// Chrome Web Store screenshots (1280x800 stills), drawn with the demo video's parts.
type Shot = "save" | "viewer" | "open";

const TEXT: Record<Shot, [string, string]> = {
  save: ["⌘ Cmd + click an image", "It goes straight into your folder. No menus, no Save As."],
  viewer: ["Works inside lightboxes and zoom viewers", "The viewer never sees the click, so it saves instead of zooming."],
  open: ["⌥ Option + click to open it", "The full-size image opens in a new tab, next to the page."],
};

const SCALE = 0.8;

// Cursor with the save toast beside it, in window coordinates.
const Saved: React.FC<{ x: number; y: number; index: number }> = ({ x, y, index }) => (
  <>
    <div style={{ position: "absolute", left: x + 18, top: y + 22 }}>
      <Toast ok text={`Saved ${PHOTOS[index].name}`} />
    </div>
    <div style={{ position: "absolute", left: x, top: y }}>
      <Cursor />
    </div>
  </>
);

const Lightbox: React.FC = () => (
  <div style={{ position: "absolute", inset: 0, background: "rgba(20,20,22,.88)" }}>
    <div style={{ position: "absolute", left: 360, top: 70, boxShadow: "0 30px 80px rgba(0,0,0,.4)", borderRadius: 8 }}>
      <Photo index={3} width={720} height={480} radius={8} />
    </div>
    <div style={{ position: "absolute", right: 40, top: 26, color: "rgba(255,255,255,.7)", fontSize: 16, display: "flex", gap: 24 }}>
      <span>4 / 6</span>
      <span>✕</span>
    </div>
  </div>
);

const FullImage: React.FC = () => (
  <div style={{ position: "absolute", inset: 0, background: "#0e0e0f", display: "flex", justifyContent: "center", paddingTop: 31 }}>
    {/* only ~700px of the page shows above the frame's bottom edge */}
    <Photo index={3} width={960} height={640} radius={0} />
  </div>
);

export const StoreShot: React.FC<{ shot: Shot }> = ({ shot }) => {
  const [title, line] = TEXT[shot];
  const first = photoCenter(0);
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily, color: C.fg, alignItems: "center", overflow: "hidden" }}>
      <div style={{ marginTop: 46, fontSize: 40, fontWeight: 700, letterSpacing: "-0.03em" }}>{title}</div>
      <div style={{ marginTop: 8, fontSize: 21, color: C.muted, letterSpacing: "-0.01em" }}>{line}</div>
      <div style={{ position: "absolute", left: (1280 - WIN.w * SCALE) / 2, top: 158, scale: String(SCALE), transformOrigin: "0 0" }}>
        {shot === "save" ? (
          <Browser page={<Page />} downloads={1}>
            <Saved x={first.x + 30} y={first.y + 10} index={0} />
          </Browser>
        ) : shot === "viewer" ? (
          <Browser page={<Lightbox />} downloads={2}>
            <Saved x={760} y={420} index={3} />
          </Browser>
        ) : (
          <Browser
            page={<FullImage />}
            downloads={0}
            tabs={[
              { title: "Weekend light · Photo forum", icon: "#cdb393" },
              { title: "blush-dusk.jpg (2400×1600)", icon: "#c9a09a" },
            ]}
            url={["forum.example", "/attachments/blush-dusk.jpg"]}
          />
        )}
      </div>
    </AbsoluteFill>
  );
};
