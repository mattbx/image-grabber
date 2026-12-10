import React from "react";
import { C, WIN } from "../theme";
import { Logo } from "./Logo";

const Dot: React.FC = () => <div style={{ width: 12, height: 12, borderRadius: 6, background: "#d9d9de" }} />;

const IconButton: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", color: C.muted }}>{children}</div>
);

// A simplified, light browser window. Children are drawn in window coordinates (overlays).
export const Browser: React.FC<{
  page: React.ReactNode;
  downloads: number; // 0 hides the downloads button
  downloadsPulse?: number; // 0..1 ring around the downloads button
  extensionActive?: number; // 0..1 pressed highlight on the toolbar icon
  tabs?: Array<{ title: string; icon: string }>; // the last tab is the active one
  url?: [string, string]; // host, path
  children?: React.ReactNode;
}> = ({
  page,
  downloads,
  downloadsPulse = 0,
  extensionActive = 0,
  tabs = [{ title: "Weekend light · Photo forum", icon: "#cdb393" }],
  url = ["forum.example", "/t/weekend-light"],
  children,
}) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      top: 0,
      width: WIN.w,
      height: WIN.h,
      borderRadius: 14,
      background: C.bg,
      border: `1px solid ${C.border}`,
      boxShadow: "0 30px 80px rgba(0,0,0,.10), 0 4px 14px rgba(0,0,0,.05)",
      overflow: "hidden",
    }}
  >
    {/* Tab strip */}
    <div style={{ height: 52, display: "flex", alignItems: "center", gap: 8, padding: "0 18px", background: "#f6f6f8" }}>
      <Dot />
      <Dot />
      <Dot />
      <div style={{ marginLeft: 22, marginTop: 12, display: "flex", gap: 2 }}>
        {tabs.map((t, i) => {
          const active = i === tabs.length - 1;
          return (
            <div
              key={i}
              style={{
                height: 40,
                width: 260,
                borderRadius: "10px 10px 0 0",
                background: active ? C.bg : "transparent",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "0 14px",
                fontSize: 14,
                color: active ? C.fg : C.muted,
              }}
            >
              <div style={{ width: 16, height: 16, borderRadius: 4, background: t.icon, flex: "none" }} />
              {t.title}
            </div>
          );
        })}
      </div>
    </div>
    {/* Toolbar */}
    <div style={{ height: 48, display: "flex", alignItems: "center", gap: 4, padding: "0 12px", borderBottom: `1px solid ${C.border}` }}>
      <IconButton>
        <svg width="16" height="16" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </IconButton>
      <IconButton>
        <svg width="16" height="16" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" stroke="#c4c4c8" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </IconButton>
      <IconButton>
        <svg width="16" height="16" viewBox="0 0 16 16"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 3v3h-3" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </IconButton>
      <div
        style={{
          flex: 1,
          height: 34,
          margin: "0 10px",
          borderRadius: 17,
          background: C.field,
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          fontSize: 14,
          color: C.muted,
        }}
      >
        <span style={{ color: C.fg }}>{url[0]}</span>
        {url[1]}
      </div>
      {/* Downloads */}
      <div style={{ position: "relative", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", opacity: downloads ? 1 : 0 }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 18, border: `2px solid ${C.fg}`, opacity: (1 - downloadsPulse) * (downloadsPulse > 0 ? 0.5 : 0), scale: 1 + downloadsPulse * 0.5 }} />
        <svg width="18" height="18" viewBox="0 0 18 18"><path d="M9 2v10M5 8l4 4 4-4M3 15h12" stroke={C.fg} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div style={{ position: "absolute", right: -2, top: -1, minWidth: 18, height: 18, borderRadius: 9, background: C.inverse, color: C.fgInverse, fontSize: 11, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 5px" }}>
          {downloads}
        </div>
      </div>
      {/* Image Grabber */}
      <div style={{ width: 36, height: 36, borderRadius: 18, display: "flex", alignItems: "center", justifyContent: "center", background: `rgba(29,29,31,${0.08 * extensionActive})` }}>
        <Logo size={22} />
      </div>
    </div>
    {/* Page */}
    <div style={{ position: "absolute", left: 0, top: WIN.chrome, width: WIN.w, height: WIN.h - WIN.chrome }}>{page}</div>
    {children}
  </div>
);
