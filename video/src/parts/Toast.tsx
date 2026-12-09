import React from "react";
import { C } from "../theme";

// The note Image Grabber shows next to the cursor (src/content.js).
export const Toast: React.FC<{ text: string; ok: boolean }> = ({ text, ok }) => (
  <div
    style={{
      padding: "7px 13px",
      borderRadius: 18,
      background: ok ? C.toastOk : C.toast,
      color: "#fff",
      fontSize: 15,
      fontWeight: 500,
      whiteSpace: "nowrap",
      boxShadow: "0 6px 18px rgba(0,0,0,.22)",
    }}
  >
    {text}
  </div>
);
