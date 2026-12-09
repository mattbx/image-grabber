// Colours and type from the popup's design (Figma "Image Grabber – UI", Light mode).
import { loadFont } from "@remotion/google-fonts/Inter";

export const { fontFamily } = loadFont("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const C = {
  canvas: "#f2f2f4",
  bg: "#ffffff",
  fg: "#1d1d1f",
  muted: "#6e6e73",
  field: "rgba(226, 226, 229, 0.52)",
  border: "#e1e1e5",
  inverse: "#1d1d1f",
  fgInverse: "#f7f7f8",
  toast: "rgba(28, 28, 30, 0.92)",
  toastOk: "rgba(22, 128, 84, 0.95)",
};

// Smooth Apple-like curves.
export const EASE_IN_OUT = [0.6, 0, 0.15, 1] as const; // quick start, long settle
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// Browser window layout (window coordinates).
export const WIN = { x: 240, y: 90, w: 1440, h: 900, chrome: 100 };
export const EXT_ICON = { x: 1404, y: 74 };
export const DL_ICON = { x: 1362, y: 74 };
export const POPUP = { x: 1068, y: 104, w: 356 };
// Thumbnail grid on the page (window coordinates of each image's top-left).
export const GRID = { x: 240, y: 236, w: 300, h: 200, gap: 20 };
export const photoCenter = (i: number) => ({
  x: GRID.x + (i % 3) * (GRID.w + GRID.gap) + GRID.w / 2,
  y: GRID.y + Math.floor(i / 3) * (GRID.h + GRID.gap) + GRID.h / 2,
});
