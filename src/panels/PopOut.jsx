import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { PanelBottomClose } from "lucide-react";
import { panels } from "./registry.js";
import { PanelBody, SPRING } from "./Slot.jsx";
import { inheritedVars, mirrorInto } from "./popout.js";

const clampBox = ({ x, y, w, h }) => {
  w = Math.max(280, Math.min(w, innerWidth - 16));
  h = Math.max(200, Math.min(h, innerHeight - 16));
  return { w, h, x: Math.max(80 - w, Math.min(x, innerWidth - 80)), y: Math.max(0, Math.min(y, innerHeight - 40)) };
};

/** Drag the header to move, the corner to resize. Style changes go straight to the DOM; state commits on release. */
function useFrame(initial) {
  // Open fully on screen; later moves only keep the header reachable.
  const [box, setBox] = useState(() => {
    const { w, h } = clampBox(initial);
    return clampBox({ w, h, x: Math.max(8, Math.min(initial.x, innerWidth - w - 8)), y: Math.max(8, Math.min(initial.y, innerHeight - h - 8)) });
  });
  const el = useRef();
  function start(e, kind) {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const from = { ...box }, x0 = e.clientX, y0 = e.clientY;
    let now = from;
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      now = clampBox(kind === "move" ? { ...from, x: from.x + dx, y: from.y + dy } : { ...from, w: from.w + dx, h: from.h + dy });
      Object.assign(el.current.style, { left: now.x + "px", top: now.y + "px", width: now.w + "px", height: now.h + "px" });
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.removeEventListener("lostpointercapture", end);
      document.body.classList.remove("popmoving");
      setBox(now);
    };
    document.body.classList.add("popmoving");
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("lostpointercapture", end);
  }
  return { box, el, start };
}

/** In-app floating window: used where Document Picture-in-Picture isn't available. */
function Floating({ id, from, z, anchor, props, onReturn, onFront }) {
  const { icon: Icon, name } = panels[id];
  const { box, el, start } = useFrame({ x: from.left + 24, y: from.top + 24, w: from.width, h: from.height });
  const [vars] = useState(() => inheritedVars(anchor.current));
  return createPortal(
    <motion.section ref={el} className="popfloat panel slot card" data-panel={id} data-popout="float"
      role="dialog" aria-label={name}
      style={{ ...vars, left: box.x, top: box.y, width: box.w, height: box.h, zIndex: z }}
      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING}
      onPointerDownCapture={onFront}>
      <div className="pophead" onPointerDown={(e) => start(e, "move")}>
        <Icon /><span>{name}</span>
        <button className="popback" title={"Put " + name + " back"} onClick={onReturn}><PanelBottomClose /></button>
      </div>
      <PanelBody id={id} props={props} own animate={false} onPick={(_, change) => props.patch(change)} />
      <span className="popresize" aria-hidden="true" onPointerDown={(e) => start(e, "size")} />
    </motion.section>,
    document.body,
  );
}

/** A Document Picture-in-Picture window showing the panel, still rendered by this React tree. */
function Pip({ id, win, anchor, props, onReturn }) {
  const [root, setRoot] = useState(null);
  const back = useRef(onReturn);
  back.current = onReturn;
  useLayoutEffect(() => {
    const stop = mirrorInto(win);
    const doc = win.document;
    doc.title = panels[id].name;
    const div = doc.createElement("section");
    div.className = "popwin panel slot card";
    div.dataset.panel = id;
    div.dataset.popout = "pip";
    for (const [k, v] of Object.entries(inheritedVars(anchor.current))) div.style.setProperty(k, v);
    doc.body.append(div);
    setRoot(div);
    let gone = false;
    const hide = () => { gone = true; back.current(); };
    win.addEventListener("pagehide", hide);
    return () => {
      win.removeEventListener("pagehide", hide);
      stop();
      div.remove();
      if (!gone) win.close();
    };
  }, [win, id, anchor]);
  return root && createPortal(
    <PanelBody id={id} props={props} own animate={false} onPick={(_, change) => props.patch(change)} />,
    root,
  );
}

export default function PopOut({ pop, anchor, props, onReturn, onFront }) {
  return pop.win
    ? <Pip id={pop.id} win={pop.win} anchor={anchor} props={props} onReturn={onReturn} />
    : <Floating id={pop.id} from={pop.from} z={pop.z} anchor={anchor} props={props} onReturn={onReturn} onFront={onFront} />;
}
