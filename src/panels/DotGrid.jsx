import React, { useId } from "react";
import { dotOpacity, GRID } from "./viewport.js";

/** Screen-space dot grid. (x,y) is where board point 0,0 sits on screen, k the zoom. */
export default function DotGrid({ x, y, k, gap = GRID }) {
  const id = "dots" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const s = gap * k, opacity = dotOpacity(s);
  return <svg className="dotgrid" aria-hidden="true" data-dots={opacity ? "on" : "off"}>
    {opacity > 0 && <>
      <defs>
        <pattern id={id} patternUnits="userSpaceOnUse" x={x - s / 2} y={y - s / 2} width={s} height={s}>
          <circle cx={s / 2} cy={s / 2} r={Math.max(0.8, Math.min(1.25, 0.65 + k * 0.4))} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} opacity={opacity} />
    </>}
  </svg>;
}
