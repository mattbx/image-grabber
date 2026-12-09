import React from "react";
import { C } from "../theme";

// A floating caption near the bottom of the frame. `t` is 0..1 visibility.
export const Caption: React.FC<{ t: number; children: React.ReactNode }> = ({ t, children }) => (
  <div style={{ position: "absolute", left: 0, right: 0, bottom: 56, display: "flex", justifyContent: "center", opacity: t, translate: `0 ${(1 - t) * 16}px` }}>
    <div
      style={{
        padding: "16px 30px",
        borderRadius: 999,
        background: C.inverse,
        color: C.fgInverse,
        fontSize: 40,
        fontWeight: 600,
        letterSpacing: "-0.02em",
        boxShadow: "0 12px 30px rgba(0,0,0,.18)",
        display: "flex",
        alignItems: "center",
        gap: 14,
      }}
    >
      {children}
    </div>
  </div>
);

export const Key: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ display: "inline-flex", minWidth: 52, height: 52, padding: "0 12px", alignItems: "center", justifyContent: "center", borderRadius: 12, background: "rgba(255,255,255,.14)", border: "1px solid rgba(255,255,255,.22)" }}>
    {children}
  </span>
);
