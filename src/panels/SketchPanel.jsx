import React, { lazy, useState } from "react";
import { Maximize2, X } from "lucide-react";
import useNarrow from "./useNarrow";
import { boardOf, layout } from "./boardModel.js";
import BoardItems from "./BoardItems.jsx";

const Sketch = lazy(() => import("../Sketch"));

export default function SketchPanel(props) {
  const narrow = useNarrow();
  const [full, open] = useState(false);
  const board = boardOf(props.p);
  const editor = <Sketch key={board.id} {...props} board={board} close={narrow ? () => open(false) : undefined} />;
  if (!narrow) return editor;
  const b = layout(board.items).area;
  const viewBox = b ? [b.x - 30, b.y - 45, b.width + 60, b.height + 75].join(" ") : "0 0 900 460";
  return (
    <>
      <button className="thumb" title="Open whiteboard" onClick={() => open(true)}>
        <svg viewBox={viewBox} aria-hidden="true">
          <BoardItems p={props.p} board={board} />
        </svg>
        {!board.items.length && <span>Tap to sketch</span>}
        <Maximize2 />
      </button>
      {full && (
        <div className="boardfull">
          <section className="panel glass">
            <div className="boardhead">
              <h2>Whiteboard</h2>
              <button title="Close whiteboard" onClick={() => open(false)}><X /></button>
            </div>
            {editor}
          </section>
        </div>
      )}
    </>
  );
}
