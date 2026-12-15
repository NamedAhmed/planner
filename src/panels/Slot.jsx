import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { enabledOf, panels } from "./registry.js";
import "./panels.css";

/** One bottom slot: a compact header switcher over the chosen panel. */
export default function Slot({ id, onPick, className = "", ...props }) {
  const [open, set] = useState(false);
  const box = useRef();
  useEffect(() => {
    if (!open) return;
    const away = (e) => !box.current?.contains(e.target) && set(false);
    const esc = (e) => e.key === "Escape" && set(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const { name, icon: Icon, Component } = panels[id];
  return (
    <section className={"panel glass slot " + className}>
      <div className="slothead" ref={box}>
        <button
          className="switcher"
          aria-haspopup="menu"
          aria-expanded={open}
          title="Change panel"
          onClick={() => set(!open)}
        >
          <Icon />
          <span>{name}</span>
          <ChevronDown />
        </button>
        {open && (
          <div className="slotmenu" role="menu">
            {enabledOf(props.p).map((k) => {
              const I = panels[k].icon;
              return (
                <button
                  key={k}
                  role="menuitem"
                  title={panels[k].blurb}
                  onClick={() => {
                    set(false);
                    onPick(k);
                  }}
                >
                  <I />
                  <span>{panels[k].name}</span>
                  {k === id && <Check />}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <Component key={id} {...props} />
    </section>
  );
}
