import React, { useState } from "react";
import { Maximize2, X } from "lucide-react";
import Sketch from "../Sketch";
import useNarrow from "./useNarrow";

function Thumbnail({ p, open }) {
  const labels = p.sketchLabels || [];
  return (
    <button className="thumb" title="Open whiteboard" onClick={open}>
      <svg viewBox="0 0 900 460" aria-hidden="true">
        {p.lines.map((line, i) => (
          <polyline
            key={i}
            points={line}
            fill="none"
            stroke={p.inkColors?.[i] || "#82cfff"}
            strokeWidth="6"
            strokeLinecap="round"
          />
        ))}
        {labels.map((a, i) => (
          <text key={i} x={a.x} y={a.y} fill={a.color} fontSize="26">
            {a.text}
          </text>
        ))}
      </svg>
      {!p.lines.length && !labels.length && <span>Tap to sketch</span>}
      <Maximize2 />
    </button>
  );
}

export default function SketchPanel(props) {
  const narrow = useNarrow();
  const [full, open] = useState(false);
  const board = <Sketch {...props} hint="Sketch an idea, or drop an image here" />;
  if (!narrow) return board;
  return (
    <>
      <Thumbnail p={props.p} open={() => open(true)} />
      {full && (
        <div className="boardfull">
          <section className="panel glass">
            <div className="boardhead">
              <h2>Whiteboard</h2>
              <button title="Close whiteboard" onClick={() => open(false)}>
                <X />
              </button>
            </div>
            {board}
          </section>
        </div>
      )}
    </>
  );
}
