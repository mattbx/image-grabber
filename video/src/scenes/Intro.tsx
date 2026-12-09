import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig, spring } from "remotion";
import { C, fontFamily } from "../theme";
import { Logo } from "../parts/Logo";

export const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: 24 });
  const title = interpolate(f, [10, 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const sub = interpolate(f, [20, 40], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily, color: C.fg, alignItems: "center", justifyContent: "center", gap: 36 }}>
      <div style={{ scale: String(0.6 + 0.4 * pop), opacity: pop }}>
        <Logo size={180} />
      </div>
      <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: "-0.045em", opacity: title, translate: `0 ${(1 - title) * 24}px` }}>Image Grabber</div>
      <div style={{ fontSize: 48, color: C.muted, letterSpacing: "-0.02em", opacity: sub, translate: `0 ${(1 - sub) * 18}px` }}>
        Save any image in one click.
      </div>
    </AbsoluteFill>
  );
};
