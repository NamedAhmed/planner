import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { enabledOf, panels } from "./registry.js";
import { canDrop, dropPoint, prepareDrop, readDrag, receive } from "./drop.js";
import { nodeHeight, nodeWidth } from "./diagramModel.js";
import "./panels.css";

export default function Slot({ id, onPick, ...props }) {
  const box = useRef();
  const current = useRef();
  const [focused, setFocused] = useState(false);
  const { p, say } = props;
  const { Component } = panels[id];
  useLayoutEffect(() => {
    current.current = { p, onPick };
  });
  useLayoutEffect(() => {
    const tab = box.current.querySelector("[aria-pressed=true]");
    const bar = tab.parentElement;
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
      e.preventDefault();
      const el = targetAt(e.clientX, e.clientY);
      e.dataTransfer.dropEffect = el ? "copy" : "none";
      highlight(el);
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

  return (
    <section ref={box} className="panel glass slot">
      <div className={focused ? "slothead slotmenu" : "slothead"} role="toolbar" aria-label="Project panels"
        onFocus={() => setFocused(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
        onKeyDown={(e) => {
          const buttons = Array.from(e.currentTarget.children);
          const index = buttons.indexOf(e.target);
          const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 }[e.key];
          if (next == null) return;
          e.preventDefault();
          buttons.at(next % buttons.length).focus();
        }}>
        {enabledOf(p).map((key) => {
          const { icon: Icon, name, blurb } = panels[key];
          return (
            <button key={key} data-drop={key} aria-pressed={key === id}
              className={key === id ? "switcher" : undefined} tabIndex={key === id ? 0 : -1}
              title={blurb} onClick={() => onPick(key)}>
              <Icon /><span>{name}</span>
            </button>
          );
        })}
      </div>
      <div className="panelbody" data-drop={id}>
        <Component key={id} {...props} />
      </div>
    </section>
  );
}
