import React from "react";
import { AbsoluteFill } from "remotion";
import { C, WIN, fontFamily } from "../theme";
import { Cam, project } from "../motion";
import { Cursor } from "./Cursor";

// The canvas: a soft background, the browser window under a camera, and the cursor on top
// (drawn in frame space so it stays the same size while the camera zooms).
export const Stage: React.FC<{
  cam: Cam;
  cursor: { x: number; y: number; o: number; press: number }; // window coordinates
  world: React.ReactNode;
  overlay?: React.ReactNode;
}> = ({ cam, cursor, world, overlay }) => {
  const p = project(cam, cursor.x, cursor.y);
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1920,
          height: 1080,
          transformOrigin: "0 0",
          translate: `${960 - cam.x * cam.s}px ${540 - cam.y * cam.s}px`,
          scale: String(cam.s),
        }}
      >
        <div style={{ position: "absolute", left: WIN.x, top: WIN.y }}>{world}</div>
      </div>
      {/* click ring */}
      <div
        style={{
          position: "absolute",
          left: p.x - 26,
          top: p.y - 26,
          width: 52,
          height: 52,
          borderRadius: 26,
          background: "rgba(29,29,31,.16)",
          opacity: cursor.press * cursor.o,
          scale: String(0.5 + cursor.press * 0.5),
        }}
      />
      <div style={{ position: "absolute", left: p.x, top: p.y, opacity: cursor.o, scale: String(1 - 0.12 * cursor.press), transformOrigin: "0 0" }}>
        <Cursor />
      </div>
      {overlay}
    </AbsoluteFill>
  );
};
