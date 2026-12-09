import React from "react";

// macOS-style arrow. The tip is at the top-left (0,0) of the element.
export const Cursor: React.FC = () => (
  <svg width="30" height="30" viewBox="0 0 22 22" style={{ display: "block", overflow: "visible", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))" }}>
    <path d="M1 1 L1 17 L5.5 12.8 L8.6 19.5 L11.2 18.3 L8.2 11.8 L14 11.6 Z" fill="#1d1d1f" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);
