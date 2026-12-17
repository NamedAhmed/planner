import React, { useRef, useState } from "react";
import Slot from "./Slot.jsx";
import { panels, layoutOf } from "./registry.js";
import {
  addPanel, canRemove, groupOf, hiddenOf, idsOf, movePanel, removePanel, setOn, setWeights, shownOf,
} from "./layoutModel.js";

const MIN = 0.25;
const NAMES = { top: "Move to top", left: "Move to bottom left", right: "Move to bottom right" };

function Divider({ weights, dock, onLive, onDone }) {
  const drag = useRef(null);
  return (
    <div className="split" role="separator" aria-orientation="vertical" aria-label="Resize panels" tabIndex={0}
      onDoubleClick={() => onDone([1, 1])}
      onPointerDown={(e) => {
        const width = dock.current.getBoundingClientRect().width;
        drag.current = { x: e.clientX, unit: (weights[0] + weights[1]) / width, start: weights, now: weights };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const pair = d.start[0] + d.start[1];
        const a = Math.max(MIN, Math.min(pair - MIN, d.start[0] + (e.clientX - d.x) * d.unit));
        d.now = [a, pair - a];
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

/** Where a dragged tab would land: { g, index } or null. */
function hit(layout, x, y, id) {
  const card = document.elementFromPoint(x, y)?.closest("[data-group]");
  if (!card) return null;
  const g = card.dataset.group.split(" ")[0];
  if (!layout[g]) return null;
  const tabs = [...card.querySelectorAll(".slottabs [data-tab]")].filter((b) => b.dataset.tab !== id);
  const inRow = y <= card.querySelector(".slottabs").getBoundingClientRect().bottom + 6;
  let index = tabs.length;
  if (inRow) {
    const i = tabs.findIndex((b) => { const r = b.getBoundingClientRect(); return x < r.left + r.width / 2; });
    if (i >= 0) index = i;
  }
  return movePanel(layout, id, g, index) === layout ? null : { g, index };
}

/**
 * The plan area and the two panel areas below it. Each is a tab group: drag a
 * tab (or the grip) to reorder it or move it to another group.
 */
export default function Dock({ p, patch, say, narrow, head, split, quick, peers, setViewing }) {
  const layout = layoutOf(p);
  const dock = useRef();
  const [live, setLive] = useState(null);
  const [drag, setDrag] = useState(null); // { id, target }
  const [phoneOn, setPhoneOn] = useState("");
  const dragged = useRef(0);
  const save = (next) => patch({ layout: next, enabled: idsOf(next), panels: [next.left.on, next.right.on] });

  const bottom = [...layout.left.tabs, ...layout.right.tabs];
  const phoneId = bottom.includes(phoneOn) ? phoneOn : layout.left.on || layout.right.on;
  const shown = narrow ? [layout.top.on, phoneId] : shownOf(layout);
  const primaryPlan = ["parts", "status"].find((id) => shown.includes(id)) || "";
  const slotProps = { p, patch, say, quick, peers, setViewing, primaryPlan };
  const hidden = hiddenOf(layout, Object.keys(panels));

  function startDrag(e, id) {
    if (e.button !== 0) return;
    const start = [e.clientX, e.clientY];
    const grip = e.currentTarget.classList.contains("slotgrip");
    if (grip) e.preventDefault();
    let ghost, moved = false, target = null;
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 5) return;
      if (!moved) {
        moved = true;
        ghost = document.createElement("div");
        ghost.className = "tabghost";
        ghost.textContent = panels[id].name;
        document.body.append(ghost);
        document.body.classList.add("tabdragging");
        setDrag({ id, target: null });
      }
      ev.preventDefault();
      ghost.style.transform = `translate(${ev.clientX + 10}px,${ev.clientY + 12}px)`;
      const next = hit(layout, ev.clientX, ev.clientY, id);
      if (next?.g !== target?.g || next?.index !== target?.index) {
        target = next;
        setDrag({ id, target });
      }
    };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      ghost?.remove();
      document.body.classList.remove("tabdragging");
      setDrag(null);
      if (!moved) return;
      dragged.current = Date.now();
      const to = ev.type === "pointerup" ? hit(layout, ev.clientX, ev.clientY, id) : null;
      if (to) save(movePanel(layout, id, to.g, to.index));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  const ctl = (g) => ({
    hidden,
    onAdd: (id) => save(addPanel(layout, id, g)),
    onClose: (id) => save(removePanel(layout, id)),
    canClose: (id) => canRemove(layout, id),
    moves: (id) => Object.keys(NAMES)
      .filter((to) => to !== groupOf(layout, id) && movePanel(layout, id, to) !== layout)
      .map((to) => ({ g: to, label: NAMES[to] })),
    onMove: (id, to) => save(movePanel(layout, id, to)),
    onDrag: narrow ? undefined : startDrag,
    wasDrag: () => Date.now() - dragged.current < 300,
    dragging: drag?.id,
    dropAt: drag?.target?.g === g ? drag.target.index : null,
  });
  const pick = (id, change) => patch({ layout: setOn(layout, id), ...change });

  const top = (
    <Slot key={p.id + "-top"} id={layout.top.on || layout.left.on} tabs={layout.top.tabs} group="top" head={head}
      className="plan" {...slotProps} ctl={ctl("top")} onPick={pick} />
  );

  if (narrow) {
    // Plan on top, then one tabbed area holding every other panel.
    const g = groupOf(layout, phoneId) || "left";
    return (
      <>
        {top}
        <div className="dock">
          <Slot key={p.id} id={phoneId} tabs={bottom} group={g} {...slotProps} ctl={ctl(g)}
            onPick={(next, change) => { setPhoneOn(next); if (change && Object.keys(change).length) patch(change); }} />
        </div>
      </>
    );
  }

  const weights = live || [layout.left.w, layout.right.w];
  const sides = ["left", "right"].filter((g) => layout[g].tabs.length);
  const empty = ["left", "right"].find((g) => !layout[g].tabs.length);
  return (
    <>
      {top}
      {split}
      <div className="dock" ref={dock}>
        {sides.map((g, i) => [
          i > 0 && (
            <Divider key="divider" weights={weights} dock={dock} onLive={setLive}
              onDone={(w) => { setLive(null); save(setWeights(layout, w)); }} />
          ),
          <div key={p.id + "-" + g} className="dockcol" style={{ flex: (sides.length > 1 ? weights[i] : 1) + " 1 0" }}>
            <Slot id={layout[g].on} tabs={layout[g].tabs} group={g} {...slotProps} ctl={ctl(g)} onPick={pick} />
          </div>,
        ])}
        {empty && drag && (
          <div className="dropstrip card" data-group={empty} data-side={empty} data-target={drag.target?.g === empty || undefined}>
            <div className="slottabs" />
          </div>
        )}
      </div>
    </>
  );
}
