import React, { useId } from "react";

// Calm abstract "photos": a soft sky, a sun and two layers of hills.
export const PHOTOS = [
  { name: "soft-dunes.jpg", sky: ["#efe4d6", "#ddc9ae"], sun: "#f8f2e9", hills: ["#cdb393", "#b39572"] },
  { name: "sage-hills.jpg", sky: ["#e3e9df", "#c8d4c3"], sun: "#f4f6f0", hills: ["#a9b9a2", "#8a9c84"] },
  { name: "slate-lake.jpg", sky: ["#dde2e9", "#bac3cf"], sun: "#f0f2f6", hills: ["#919cab", "#6f7a89"] },
  { name: "blush-dusk.jpg", sky: ["#f1e1dc", "#e0c2bc"], sun: "#f9efec", hills: ["#c9a09a", "#ad8680"] },
  { name: "fog-pines.jpg", sky: ["#e8e8ea", "#d0d0d4"], sun: "#f6f6f7", hills: ["#ababb0", "#8b8b91"] },
  { name: "night-ridge.jpg", sky: ["#34343a", "#1d1d1f"], sun: "#dedee1", hills: ["#45454c", "#2b2b30"] },
];

export const Photo: React.FC<{ index: number; width: number; height: number; radius?: number }> = ({
  index,
  width,
  height,
  radius = 10,
}) => {
  const p = PHOTOS[index];
  const id = `sky-${index}-${useId().replace(/:/g, "")}`;
  return (
    <svg width={width} height={height} viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" style={{ display: "block", borderRadius: radius }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
      </defs>
      <rect width="300" height="200" fill={`url(#${id})`} />
      <circle cx={190 - index * 12} cy={78 + (index % 2) * 8} r="26" fill={p.sun} />
      <path d={`M0 ${132 + (index % 3) * 6} C 60 ${108 + index * 2}, 120 ${150 - index * 3}, 180 ${124 + (index % 2) * 10} S 270 ${104 + index * 3}, 300 ${118} V200 H0Z`} fill={p.hills[0]} />
      <path d={`M0 ${170 - (index % 2) * 6} C 70 ${150 + index}, 140 ${182 - index * 2}, 210 ${160} S 280 ${150 + (index % 3) * 4}, 300 ${158} V200 H0Z`} fill={p.hills[1]} />
    </svg>
  );
};
