import React from "react";
import { C, GRID, WIN } from "../theme";
import { Photo } from "./Photo";

// A minimal photo-forum post with six thumbnails. `pressed` is 0..1 per thumbnail.
export const Page: React.FC<{ pressed?: number[] }> = ({ pressed = [] }) => (
  <div style={{ position: "absolute", inset: 0, background: C.bg }}>
    <div style={{ position: "absolute", left: GRID.x, top: 40 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 18, background: "linear-gradient(135deg,#ddc9ae,#a9b9a2)" }} />
        <div>
          <div style={{ fontSize: 15, fontWeight: 600, color: C.fg }}>trailmix</div>
          <div style={{ fontSize: 13, color: C.muted }}>Posted in Photography · 6 photos</div>
        </div>
      </div>
      <div style={{ marginTop: 18, fontSize: 30, fontWeight: 700, letterSpacing: "-0.03em", color: C.fg }}>Weekend light</div>
    </div>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div
        key={i}
        style={{
          position: "absolute",
          left: GRID.x + (i % 3) * (GRID.w + GRID.gap),
          top: GRID.y - WIN.chrome + Math.floor(i / 3) * (GRID.h + GRID.gap),
          scale: 1 - 0.025 * (pressed[i] ?? 0),
          borderRadius: 10,
          boxShadow: "0 1px 2px rgba(0,0,0,.06)",
        }}
      >
        <Photo index={i} width={GRID.w} height={GRID.h} />
      </div>
    ))}
  </div>
);
