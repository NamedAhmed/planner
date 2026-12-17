import React, { useRef, useState } from "react";
import Slot from "./Slot.jsx";
import { panels, layoutOf } from "./registry.js";
import { addPanel, hiddenOf, idsOf, movePanel, removePanel, setOn, setWeights } from "./layoutModel.js";

const MIN = 0.25;

function Divider({ a, b, weights, dock, onLive, onDone }) {
  const drag = useRef(null);
  return (
    <div className="split" role="separator" aria-orientation="vertical" aria-label="Resize panels" tabIndex={0}
      onDoubleClick={() => onDone(weights.map((w, i) => (i === a || i === b ? (weights[a] + weights[b]) / 2 : w)))}
      onPointerDown={(e) => {
        const width = dock.current.getBoundingClientRect().width;
        const total = weights.reduce((n, w) => n + w, 0);
        drag.current = { x: e.clientX, unit: total / width, start: weights, now: weights };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const pair = d.start[a] + d.start[b];
        const wa = Math.max(MIN, Math.min(pair - MIN, d.start[a] + (e.clientX - d.x) * d.unit));
        d.now = d.start.map((w, i) => (i === a ? wa : i === b ? pair - wa : w));
        onLive(d.now);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d) onDone(d.now);
      }}>
      <i />
    </div>
  );
}

/** The row of panel columns. Hover controls add, remove and move panels. */
export default function Dock({ p, patch, say, narrow }) {
  const layout = layoutOf(p);
  const dock = useRef();
  const [live, setLive] = useState(null);
  const [target, setTarget] = useState(null);
  const [phoneOn, setPhoneOn] = useState("");
  const save = (next) => patch({ layout: next, enabled: idsOf(next) });
  const slotProps = { p, patch, say };

  if (narrow) {
    // One tabbed area: every panel in the layout, in column order.
    const tabs = idsOf(layout);
    const id = tabs.includes(phoneOn) ? phoneOn : layout.cols[0].on;
    return (
      <div className="dock">
        <Slot key={p.id} id={id} tabs={tabs} {...slotProps}
          onPick={(next, change) => { setPhoneOn(next); if (change && Object.keys(change).length) patch(change); }} />
      </div>
    );
  }

  const weights = live || layout.cols.map((c) => c.w);
  function hit(e, id) {
    const rect = dock.current.getBoundingClientRect();
    if (e.clientY < rect.top - 40 || e.clientY > rect.bottom + 40) return null;
    const cols = [...dock.current.querySelectorAll(":scope > [data-col]")];
    let i = cols.findIndex((c) => e.clientX < c.getBoundingClientRect().right);
    if (i < 0) i = cols.length - 1;
    const r = cols[i].getBoundingClientRect();
    const f = (e.clientX - r.left) / r.width;
    const to = { col: i, side: f < 0.22 ? "before" : f > 0.78 ? "after" : "tab" };
    return movePanel(layout, id, to) === layout ? null : to;
  }
  function grip(e, id) {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = [e.clientX, e.clientY];
    let ghost, moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 5) return;
      if (!moved) {
        moved = true;
        ghost = document.createElement("div");
        ghost.className = "resource-drag";
        ghost.textContent = panels[id].name;
        document.body.append(ghost);
      }
      ghost.style.transform = `translate(${ev.clientX}px,${ev.clientY - 40}px)`;
      setTarget(hit(ev, id));
    };
    const end = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      ghost?.remove();
      setTarget(null);
      const to = moved && ev.type === "pointerup" ? hit(ev, id) : null;
      if (to) save(movePanel(layout, id, to));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  const hidden = hiddenOf(layout, Object.keys(panels));
  return (
    <div className="dock" ref={dock}>
      {layout.cols.flatMap((c, i) => [
        i > 0 && (
          <Divider key={"d" + i} a={i - 1} b={i} weights={weights} dock={dock} onLive={setLive}
            onDone={(w) => { setLive(null); save(setWeights(layout, w)); }} />
        ),
        <div key={p.id + "-" + i} data-col={i} data-side={target?.col === i ? target.side : undefined}
          className="dockcol" style={{ flex: weights[i] + " 1 0" }}>
          <Slot id={c.on} tabs={c.tabs} {...slotProps}
            ctl={{
              hidden, onGrip: grip,
              canRemove: idsOf(layout).length > 1,
              onAdd: (id) => save(addPanel(layout, id, i)),
              onRemove: () => save(removePanel(layout, c.on)),
            }}
            onPick={(id, change) => patch({ layout: setOn(layout, id), ...change })} />
        </div>,
      ])}
    </div>
  );
}
