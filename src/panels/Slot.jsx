import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { fade, move, snap, useCalm } from "../motion.js";
import { ArrowRightLeft, GripVertical, PanelBottomClose, PictureInPicture2 } from "lucide-react";
import { panels } from "./registry.js";
import { useDropBus } from "./useDropBus.js";
import { useDismiss } from "./useDismiss.js";
import "./ctrlHeld.js";
import "./panels.css";

export const SPRING = move;
const MENU_SPRING = snap;

/** A tab's right-click menu: move it to another group, or open/return its window. */
function TabMenu({ menu, ctl, close }) {
  const ref = useRef();
  useDismiss(ref, close);
  // Keep the menu on screen; open upward when there is no room below.
  useLayoutEffect(() => {
    const el = ref.current, r = el.getBoundingClientRect();
    if (r.bottom > innerHeight - 8) el.style.top = Math.max(8, menu.top - r.height - 4) + "px";
    if (r.right > innerWidth - 8) el.style.left = Math.max(8, innerWidth - r.width - 8) + "px";
  }, [menu]);
  const id = menu.tab, popped = ctl.popped.has(id);
  const run = (fn) => () => { close(); fn(); };
  return (
    <motion.div ref={ref} className="addmenu" role="menu" aria-label={panels[id].name + " tab"}
      style={{ left: menu.x, top: menu.y, transformOrigin: "top left" }}
      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={MENU_SPRING}>
      {ctl.canPop && (popped ? (
        <button role="menuitem" onClick={run(() => ctl.onReturn(id))}>
          <PanelBottomClose /><span>Put back</span>
        </button>
      ) : (
        <button role="menuitem" onClick={(e) => { close(); ctl.onPop(id, e); }}>
          <PictureInPicture2 /><span>Open in window</span>
        </button>
      ))}
      {ctl.moves(id).map(({ g, label }) => (
        <button key={g} role="menuitem" onClick={run(() => ctl.onMove(id, g))}>
          <ArrowRightLeft /><span>{label}</span>
        </button>
      ))}
    </motion.div>
  );
}

const none = { current: null };

/** The panel body. `own` gives it its own drop target (a popped-out window). */
export function PanelBody({ id, props, onPick, animate = true, own = false }) {
  const box = useRef();
  useDropBus(own ? box : none, { p: props.p, say: props.say, onPick });
  const { Component } = panels[id];
  return (
    <motion.div ref={box} className="panelbody" data-drop={id}
      initial={animate ? { opacity: 0, y: 4 } : false} animate={{ opacity: 1, y: 0 }}
      transition={fade}>
      <React.Suspense fallback={null}>
        <Component {...props} />
      </React.Suspense>
    </motion.div>
  );
}

export default function Slot({ id, tabs, group, head, className, onPick, ctl, ...props }) {
  const box = useRef();
  // Reduced motion (OS or Appearance): tabs and the pill jump straight to their new place.
  const still = useCalm();
  // Drops land on the body or on a tab (a tab delivers to its panel).
  useDropBus(box, { p: props.p, say: props.say, onPick });
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  useLayoutEffect(() => {
    const tab = box.current.querySelector(".slottabs [aria-pressed=true]");
    const bar = tab?.parentElement;
    if (!bar) return;
    if (tab.offsetLeft < bar.scrollLeft || tab.offsetLeft + tab.offsetWidth > bar.scrollLeft + bar.clientWidth)
      bar.scrollLeft = tab.offsetLeft - 12;
  }, [id]);

  const [menu, setMenu] = useState(null); // { x, y, top, tab }
  const drop = ctl?.dropAt;
  const dragging = ctl?.dragging;
  const popped = ctl?.popped || new Set();
  // Tabs animate only when the tab order changes, never on unrelated re-renders.
  const order = ctl?.order ?? tabs.join();
  let shown = 0;
  const caret = <motion.i key="caret" layout={still ? false : "position"} className="tabcaret" aria-hidden="true" />;
  const live = id && panels[id];
  return (
    <section ref={box} className={"panel slot card" + (className ? " " + className : "")} data-panel={id || undefined}
      data-group={group} data-target={drop != null || undefined}>
      {head}
      <div className="slothead">
        {ctl?.onDrag && live && (
          <span className="slotgrip" title={"Drag to move " + live.name} onPointerDown={(e) => ctl.onDrag(e, id)}>
            <GripVertical />
          </span>
        )}
        <motion.div className="slottabs" role="toolbar" aria-label="Panels" layoutScroll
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
            const out = popped.has(key);
            return [
              before && caret,
              <motion.button key={key} layoutId={still ? undefined : "tab-" + key} layoutDependency={order} transition={SPRING}
                data-drop={key} data-tab={key} data-popped={out || undefined} aria-pressed={key === id}
                className={(key === id ? "switcher" : "") + (key === dragging ? " dragged" : "") || undefined}
                tabIndex={key === id ? 0 : -1} title={out ? name + " is in its own window" : blurb}
                onPointerDown={ctl?.onDrag ? (e) => e.pointerType === "mouse" && ctl.onDrag(e, key) : undefined}
                onClick={() => {
                  if (ctl?.wasDrag?.()) return;
                  if (out) return ctl.focusPop(key);
                  onPick(key);
                }}
                onContextMenu={ctl ? (e) => {
                  e.preventDefault();
                  const r = e.currentTarget.getBoundingClientRect();
                  setMenu({ x: Math.min(r.left, innerWidth - 188), y: r.bottom + 4, top: r.top, tab: key });
                } : undefined}>
                {key === id && (
                  <motion.i className="tabpill" layoutId={still ? undefined : "pill-" + group} layoutDependency={id + order}
                    transition={SPRING} aria-hidden="true" />
                )}
                <Icon /><span>{name}</span>
              </motion.button>,
            ];
          })}
          {drop != null && drop >= shown && caret}
        </motion.div>
        {ctl?.canPop && live && (
          <button className="slotpop" title={"Open " + live.name + " in a window"} onClick={(e) => ctl.onPop(id, e)}>
            <PictureInPicture2 />
          </button>
        )}
        {menu && <TabMenu menu={menu} ctl={ctl} close={() => setMenu(null)} />}
      </div>
      {live ? (
        <PanelBody key={id} id={id} props={props} onPick={onPick} animate={mounted.current} />
      ) : (
        <div className="panelbody popnote">
          {tabs.filter((t) => popped.has(t)).map((t) => (
            <button key={t} onClick={() => ctl.onReturn(t)}>
              <PanelBottomClose /><span>Put back {panels[t].name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
