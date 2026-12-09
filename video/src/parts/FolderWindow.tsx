import React from "react";
import { C } from "../theme";
import { Photo, PHOTOS } from "./Photo";

// A Finder-like window for ~/Downloads/Wallpapers. `items[i]` is 0..1 (pop-in) per file.
export const FolderWindow: React.FC<{ items: number[] }> = ({ items }) => (
  <div
    style={{
      width: 760,
      borderRadius: 14,
      background: C.bg,
      border: `1px solid ${C.border}`,
      boxShadow: "0 30px 80px rgba(0,0,0,.16), 0 4px 14px rgba(0,0,0,.06)",
      overflow: "hidden",
      color: C.fg,
    }}
  >
    <div style={{ height: 52, display: "flex", alignItems: "center", gap: 8, padding: "0 18px", background: "#f6f6f8", borderBottom: `1px solid ${C.border}` }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ width: 12, height: 12, borderRadius: 6, background: "#d9d9de" }} />
      ))}
      <svg style={{ marginLeft: 18 }} width="20" height="16" viewBox="0 0 20 16">
        <path d="M1 3a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2z" fill={C.fg} />
      </svg>
      <div style={{ fontSize: 17, fontWeight: 600 }}>Wallpapers</div>
      <div style={{ marginLeft: "auto", fontSize: 14, color: C.muted }}>Downloads › Wallpapers</div>
    </div>
    <div style={{ display: "flex", gap: 28, padding: "30px 34px 26px" }}>
      {items.map((t, i) => (
        <div key={i} style={{ width: 210, opacity: Math.min(1, t * 1.5), scale: 0.85 + 0.15 * t, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <div style={{ boxShadow: "0 2px 6px rgba(0,0,0,.12)", borderRadius: 6 }}>
            <Photo index={i} width={210} height={140} radius={6} />
          </div>
          <div style={{ fontSize: 15 }}>{PHOTOS[i].name}</div>
        </div>
      ))}
    </div>
  </div>
);
