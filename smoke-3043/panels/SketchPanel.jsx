import React, { useState } from "react";
import { Maximize2, X } from "lucide-react";
import Sketch from "../Sketch";
import useNarrow from "./useNarrow";
import { boardOf } from "./boardModel.js";
import BoardItems from "./BoardItems.jsx";

export default function SketchPanel(props) {
  const narrow = useNarrow();
  const [full, open] = useState(false);
  const board = boardOf(props.p);
  const editor = <Sketch key={board.id} {...props} board={board} />;
  if (!narrow) return editor;
  return (
    <>
      <button className="thumb" title="Open whiteboard" onClick={() => open(true)}>
        <svg viewBox="0 0 900 460" aria-hidden="true">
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
