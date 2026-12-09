import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { C, fontFamily } from "../theme";
import { Logo } from "../parts/Logo";

const up = (f: number, from: number) =>
  interpolate(f, [from, from + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });

export const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const a = up(f, 0);
  const b = up(f, 8);
  const c = up(f, 16);
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily, color: C.fg, alignItems: "center", justifyContent: "center", gap: 30 }}>
      <div style={{ opacity: a, scale: String(0.9 + 0.1 * a) }}>
        <Logo size={150} />
      </div>
      <div style={{ fontSize: 110, fontWeight: 700, letterSpacing: "-0.045em", opacity: b, translate: `0 ${(1 - b) * 20}px` }}>Image Grabber</div>
      <div style={{ fontSize: 48, letterSpacing: "-0.02em", opacity: c, translate: `0 ${(1 - c) * 16}px` }}>
        ⌘ Click to save. <span style={{ color: C.muted }}>⌥ Click to open.</span>
      </div>
      <div style={{ marginTop: 20, fontSize: 32, color: C.muted, opacity: c }}>github.com/mattbx/image-grabber</div>
    </AbsoluteFill>
  );
};
