import { Easing, interpolate } from "remotion";
import { EASE_IN_OUT, WIN } from "./theme";

const ease = Easing.bezier(...EASE_IN_OUT);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// 0 -> 1 between two frames with the house easing.
export const tween = (frame: number, from: number, to: number, easing = ease) =>
  interpolate(frame, [from, to], [0, 1], { ...clamp, easing });

// Keyframed values: [{f, ...numbers}], eased between neighbours.
export const keyframes = <K extends string>(frame: number, keys: Array<{ f: number } & Record<K, number>>): Record<K, number> => {
  let i = 0;
  while (i < keys.length - 1 && frame > keys[i + 1].f) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const t = a === b ? 0 : tween(frame, a.f, b.f);
  const out = {} as Record<K, number>;
  for (const k of Object.keys(a) as K[]) if (k !== ("f" as K)) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
};

// Press 0..1..0 around a click frame.
export const press = (frame: number, at: number) =>
  interpolate(frame, [at - 2, at, at + 4], [0, 1, 0], clamp);

export type Cam = { x: number; y: number; s: number };
// Camera: canvas point (x,y) goes to the frame centre, zoomed by s.
export const project = (cam: Cam, wx: number, wy: number) => ({
  x: (WIN.x + wx - cam.x) * cam.s + 960,
  y: (WIN.y + wy - cam.y) * cam.s + 540,
});
