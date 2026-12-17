import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRightLeft, GripVertical, Plus, X } from "lucide-react";
import { panels } from "./registry.js";
import { canDrop, dropPoint, prepareDrop, readDrag, receive } from "./drop.js";
import { nodeHeight, nodeWidth } from "./diagramModel.js";
import "./panels.css";

export default function Slot({ id, tabs, group, head, className, onPick, ctl, ...props }) {
  const box = useRef();
  const current = useRef();
  const { p, say } = props;
  const { Component } = panels[id];
  useLayoutEffect(() => {
    current.current = { p, onPick };
  });
  useLayoutEffect(() => {
    const tab = box.current.querySelector(".slottabs [aria-pressed=true]");
    const bar = tab?.parentElement;
    if (!bar) return;
    if (tab.offsetLeft < bar.scrollLeft || tab.offsetLeft + tab.offsetWidth > bar.scrollLeft + bar.clientWidth)
      bar.scrollLeft = tab.offsetLeft - 12;
  }, [id]);

  useEffect(() => {
    const root = box.current;
    let mark, active = true;
    function highlight(next) {
      if (next === mark) return;
      mark?.classList.remove("receiving");
      next?.classList.add("receiving");
      mark = next;
    }
    const clear = () => highlight(null);
    function targetAt(x, y, payload) {
      const el = document.elementFromPoint(x, y)?.closest("[data-drop]");
      return el && root.contains(el) && canDrop(el.dataset.drop, payload) ? el : null;
    }
    async function deliver(el, x, y, payloads) {
      clear();
      if (!el || !payloads.length) return;
      const dest = el.dataset.drop;
      // A drag that starts and ends in the same panel moves nothing and never copies.
      payloads = payloads.filter((a) => a.from !== dest);
      if (!payloads.length) return;
      if (!payloads.every((a) => canDrop(dest, a))) return;
      let point = dropPoint(el, x, y);
      if (dest === "diagram") {
        // Tasks already belong to a lane. A drop reveals the existing node.
        const canvas = el.querySelector(".canvas");
        point = undefined;
        if (canvas && !payloads.some((a) => a.kind === "task")) {
          const rect = canvas.getBoundingClientRect();
          const scale = rect.width / canvas.offsetWidth;
          point = {
            x: Math.max(0, (x - rect.left) / scale - nodeWidth / 2),
            y: Math.max(0, (y - rect.top) / scale - nodeHeight / 2),
          };
        }
      }
      try {
        const assets = await prepareDrop(p.id, dest, payloads);
        if (!active) return;
        const latest = current.current;
        latest.onPick(dest, receive(latest.p, dest, assets, point));
      } catch (error) {
        say(error.message || "Couldn’t add this item");
      }
    }
    function move({ detail: { x, y, payload } }) {
      highlight(targetAt(x, y, payload));
    }
    function drop({ detail: { x, y, payload } }) {
      deliver(targetAt(x, y, payload), x, y, [payload]);
    }
    function dragOver(e) {
      const el = targetAt(e.clientX, e.clientY);
      highlight(el);
      if (!el) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
    function nativeDrop(e) {
      e.preventDefault();
      const { clientX: x, clientY: y } = e;
      try {
        deliver(targetAt(x, y), x, y, readDrag(e.dataTransfer));
      } catch {
        clear();
        say("Couldn’t read dropped item");
      }
    }
    const leave = (e) => { if (!root.contains(e.relatedTarget)) clear(); };
    const handlers = [
      [window, "planner:dragmove", move], [window, "planner:drop", drop],
      [window, "planner:dragend", clear], [window, "dragend", clear],
      [root, "dragover", dragOver], [root, "dragleave", leave], [root, "drop", nativeDrop],
    ];
    handlers.forEach(([el, type, handler]) => el.addEventListener(type, handler));
    return () => {
      active = false;
      handlers.forEach(([el, type, handler]) => el.removeEventListener(type, handler));
    };
  }, [p.id]);

  const [menu, setMenu] = useState(null); // { x, y, tab? }
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (e.type === "keydown" ? e.key === "Escape" : !e.target.closest?.(".addmenu")) setMenu(null); };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
      window.removeEventListener("resize", close);
    };
  }, [menu]);
  const at = (e, tab) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: tab ? Math.min(r.left, innerWidth - 180) : Math.max(8, r.right - 160), y: r.bottom + 4, tab };
  };
  const drop = ctl?.dropAt;
  const dragging = ctl?.dragging;
  let shown = 0;
  const caret = <i key="caret" className="tabcaret" aria-hidden="true" />;
  return (
    <section ref={box} className={"panel slot card" + (className ? " " + className : "")} data-panel={id}
      data-group={group} data-target={drop != null || undefined}>
      {head}
      <div className="slothead">
        {ctl?.onDrag && (
          <span className="slotgrip" title={"Drag to move " + panels[id].name} onPointerDown={(e) => ctl.onDrag(e, id)}>
            <GripVertical />
          </span>
        )}
        <div className="slottabs" role="toolbar" aria-label="Panels"
          onKeyDown={(e) => {
            const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
            const index = buttons.indexOf(e.target);
            const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 }[e.key];
            if (next == null) return;
            e.preventDefault();
            buttons.at(next % buttons.length).focus();
          }}>
          {tabs.flatMap((key) => {
            const { icon: Icon, name, blurb } = panels[key];
            const before = drop != null && key !== dragging && shown++ === drop;
            return [
              before && caret,
              <button key={key} data-drop={key} data-tab={key} aria-pressed={key === id}
                className={(key === id ? "switcher" : "") + (key === dragging ? " dragged" : "") || undefined}
                tabIndex={key === id ? 0 : -1} title={blurb}
                onPointerDown={ctl?.onDrag ? (e) => e.pointerType === "mouse" && ctl.onDrag(e, key) : undefined}
                onClick={() => { if (!ctl?.wasDrag?.()) onPick(key); }}
                onContextMenu={ctl ? (e) => { e.preventDefault(); setMenu(at(e, key)); } : undefined}>
                <Icon /><span>{name}</span>
              </button>,
            ];
          })}
          {drop != null && drop >= shown && caret}
        </div>
        {ctl && (
          <button className="slotadd" title="Add panel" aria-haspopup="menu" aria-expanded={!!menu && !menu.tab}
            onClick={(e) => setMenu(menu && !menu.tab ? null : at(e))}>
            <Plus />
          </button>
        )}
        {menu && (
          <div className="addmenu" role="menu" style={{ left: menu.x, top: menu.y }}>
            {menu.tab ? (
              <>
                {ctl.moves(menu.tab).map(({ g, label }) => (
                  <button key={g} role="menuitem" onClick={() => { setMenu(null); ctl.onMove(menu.tab, g); }}>
                    <ArrowRightLeft /><span>{label}</span>
                  </button>
                ))}
                <button role="menuitem" disabled={!ctl.canClose(menu.tab)}
                  title={ctl.canClose(menu.tab) ? undefined : "Each area keeps one panel"}
                  onClick={() => { setMenu(null); ctl.onClose(menu.tab); }}>
                  <X /><span>Close {panels[menu.tab].name}</span>
                </button>
              </>
            ) : ctl.hidden.length ? (
              ctl.hidden.map((key) => {
                const { icon: Icon, name } = panels[key];
                return (
                  <button key={key} role="menuitem" onClick={() => { setMenu(null); ctl.onAdd(key); }}>
                    <Icon /><span>{name}</span>
                  </button>
                );
              })
            ) : (
              <span className="menunote">Every panel is open</span>
            )}
          </div>
        )}
      </div>
      <div className="panelbody" data-drop={id}>
        <Component key={id} {...props} />
      </div>
    </section>
  );
}
