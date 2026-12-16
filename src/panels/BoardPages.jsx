import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { blankBoard, boardsOf, changeBoard } from "./boardModel.js";

export default function BoardPages({ p, patch, board }) {
  const [editing, edit] = useState(false);
  const [removing, ask] = useState(false);
  const boards = boardsOf(p);
  function add() {
    const next = blankBoard("Page " + (boards.length + 1));
    patch({ boards: [...boards, next], activeBoard: next.id });
  }
  function remove() {
    const next = boards.filter((b) => b.id !== board.id);
    if (!next.length) next.push(blankBoard("Page 1"));
    patch({ boards: next, activeBoard: next[0].id });
  }
  return (
    <div className="pagebar boardpages">
      {boards.map((b) => b.id === board.id && editing ?
        <input key={b.id} aria-label="Whiteboard page title" autoFocus defaultValue={b.name}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== b.name) patch(changeBoard(p, { name }));
            edit(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.target.value = b.name;
            if (e.key === "Escape" || e.key === "Enter") e.target.blur();
          }} /> :
        <button key={b.id} title={b.name} className={b.id === board.id ? "on" : ""}
          ref={(el) => { if (el && b.id === board.id && el.offsetParent) {
            const bar = el.parentElement;
            if (el.offsetLeft < bar.scrollLeft || el.offsetLeft + el.offsetWidth > bar.scrollLeft + bar.clientWidth)
              bar.scrollLeft = el.offsetLeft;
          } }}
          onClick={() => patch({ activeBoard: b.id })} onDoubleClick={() => edit(true)}>{b.name}</button>
      )}
      <button title="New whiteboard page" onClick={add}><Plus /></button>
      <div className="spacer" />
      {removing ? <>
        <small>Delete page?</small>
        <button onClick={() => ask(false)}>Cancel</button>
        <button onClick={remove}>Delete</button>
      </> : <>
        <button className="quiet" title="Rename whiteboard page" onClick={() => edit(true)}><Pencil /></button>
        <button className="quiet" title="Delete whiteboard page" onClick={() => ask(true)}><Trash2 /></button>
      </>}
    </div>
  );
}
