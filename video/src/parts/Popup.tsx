import React from "react";
import { C } from "../theme";
import { Logo } from "./Logo";

const FOLDERS = ["Trip photos", "Wallpapers", "Forum saves"];

const card: React.CSSProperties = {
  border: `1px solid ${C.border}`,
  borderRadius: 12,
  padding: 12,
  display: "flex",
  flexDirection: "column",
  gap: 8,
};
const label: React.CSSProperties = { fontSize: 14, fontWeight: 600, letterSpacing: "-0.02em" };
const select: React.CSSProperties = {
  width: 186,
  padding: "9px 10px",
  borderRadius: 7,
  background: C.field,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};
const Chevron = () => (
  <svg width="10" height="6"><path d="M1 1l4 4 4-4" stroke={C.muted} strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

// The extension popup (src/popup.html), drawn at its real 356px size.
// `pick` goes 0 -> 1 as the selected folder changes from "Trip photos" to "Wallpapers".
export const Popup: React.FC<{ pick: number; saved: number }> = ({ pick, saved }) => {
  const folder = pick < 0.5 ? FOLDERS[0] : FOLDERS[1];
  const textFade = pick < 0.5 ? 1 - pick * 2 : pick * 2 - 1;
  return (
    <div
      style={{
        width: 356,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 9,
        background: C.bg,
        color: C.fg,
        fontSize: 13,
        lineHeight: 1.35,
        borderRadius: 12,
        border: `1px solid ${C.border}`,
        boxShadow: "0 24px 60px rgba(0,0,0,.14), 0 4px 12px rgba(0,0,0,.06)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 5 }}>
        <Logo size={32} />
        <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.04em" }}>Image Grabber</div>
      </div>
      <div style={card}>
        <div style={label}>Save images to</div>
        <div style={{ display: "flex", borderRadius: 7, background: C.field, padding: "9px 10px", marginTop: 2 }}>
          <span style={{ color: C.muted }}>Downloads/</span>
          <span style={{ opacity: textFade }}>{folder}</span>
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
          {FOLDERS.map((f, i) => {
            const on = i === 0 ? 1 - pick : i === 1 ? pick : 0;
            return (
              <div
                key={f}
                style={{
                  position: "relative",
                  padding: "2px 8px",
                  borderRadius: 99,
                  border: `1px solid ${C.border}`,
                  fontSize: 12,
                }}
              >
                <div style={{ position: "absolute", inset: -1, borderRadius: 99, background: C.inverse, opacity: on }} />
                <span style={{ position: "relative", color: on > 0.5 ? C.fgInverse : C.fg }}>{f}</span>
              </div>
            );
          })}
        </div>
        <div style={{ color: C.muted, fontSize: 12, display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: textFade }}>Images go to ~/Downloads/{folder}/</span>
          <span style={{ color: C.fg, opacity: saved }}>Saved</span>
        </div>
      </div>
      <div style={card}>
        <div style={label}>Shortcuts</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span>Save image</span>
          <div style={select}>⌘ Cmd + click <Chevron /></div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span>Open in new tab</span>
          <div style={select}>⌥ Option + click <Chevron /></div>
        </div>
      </div>
      <div style={{ ...card, ...label, flexDirection: "row" }}>▸ Image hosting sites</div>
      <div style={{ ...card, ...label, flexDirection: "row" }}>▸ Galleries (gallery-dl)</div>
    </div>
  );
};
