import { useEffect, useRef } from "react";

/**
 * Close a menu or popover on any way out: a press outside it, Escape, resize,
 * scroll, window blur or the tab going hidden. Listens in the menu's own
 * document too, so it also works inside a popped-out window.
 */
export function useDismiss(ref, close) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const done = () => latest.current();
    const outside = (e) => { if (!ref.current?.contains(e.target)) done(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(); } };
    const scroll = (e) => { if (!ref.current?.contains(e.target)) done(); };
    const docs = [...new Set([document, ref.current?.ownerDocument].filter(Boolean))];
    const on = [];
    for (const doc of docs) {
      const view = doc.defaultView;
      on.push([doc, "pointerdown", outside, true], [doc, "keydown", key, true], [doc, "scroll", scroll, true],
        [view, "resize", done], [view, "blur", done], [doc, "visibilitychange", done]);
    }
    on.forEach(([t, type, fn, cap]) => t.addEventListener(type, fn, cap));
    return () => on.forEach(([t, type, fn, cap]) => t.removeEventListener(type, fn, cap));
  }, [ref]);
}
