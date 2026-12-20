import { useEffect, useLayoutEffect, useRef } from "react";
import { canDrop, dropPoint, mime, prepareDrop, readDrag, receive } from "./drop.js";
import { nodeHeight, nodeWidth } from "./diagramModel.js";
import { pipPointerDown } from "./popout.js";
import { boardOf } from "./boardModel.js";

/**
 * Deliver drag-bus drops (window `planner:dragmove/drop/dragend`) and native
 * file drops that land on a `[data-drop]` element inside `root`. Highlights
 * the target while hovering and always clears it on drop, dragend, leave or blur.
 */
export function useDropBus(root, { p, say, onPick }) {
  const current = useRef();
  useLayoutEffect(() => {
    current.current = { p, onPick, say };
  });
  useEffect(() => {
    const box = root.current;
    if (!box) return;
    let mark, active = true;
    function highlight(next) {
      if (next === mark) return;
      mark?.classList.remove("receiving");
      next?.classList.add("receiving");
      mark = next;
    }
    const clear = () => highlight(null);
    function targetAt(x, y, payload) {
      const el = box.ownerDocument.elementFromPoint(x, y)?.closest("[data-drop]");
      return el && box.contains(el) && canDrop(el.dataset.drop, payload) ? el : null;
    }
    // A drag inside a Picture-in-Picture window reports that window's
    // coordinates; they mean nothing in this document.
    const foreign = () => pipPointerDown() && box.ownerDocument === document;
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
      const { p, say } = current.current;
      try {
        const assets = await prepareDrop(p.id, dest, payloads);
        if (!active) return;
        const latest = current.current;
        const change = receive(latest.p, dest, assets, point);
        if (dest === "sketch") {
          // Only a local drop belongs in this editor's undo history.
          const before = boardOf(latest.p);
          const after = change.boards.find(b => b.id === before.id);
          window.dispatchEvent(new CustomEvent("planner:boarddrop", {
            detail: { project: latest.p.id, before, after },
          }));
        }
        latest.onPick(dest, change);
      } catch (error) {
        say(error.message || "Couldn’t add this item");
      }
    }
    function move({ detail: { x, y, payload } }) {
      highlight(foreign() ? null : targetAt(x, y, payload));
    }
    function drop({ detail: { x, y, payload } }) {
      if (foreign()) return clear();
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
      // Text dragged inside or into the doc editor is the editor's own drop.
      const dt = e.dataTransfer;
      if (e.target.closest?.(".ProseMirror") && !dt.files.length && !dt.types.includes(mime)) return clear();
      e.preventDefault();
      const { clientX: x, clientY: y } = e;
      try {
        deliver(targetAt(x, y), x, y, readDrag(e.dataTransfer));
      } catch {
        clear();
        current.current.say("Couldn’t read dropped item");
      }
    }
    const leave = (e) => { if (!box.contains(e.relatedTarget)) clear(); };
    const view = box.ownerDocument.defaultView;
    const handlers = [
      [window, "planner:dragmove", move], [window, "planner:drop", drop],
      [window, "planner:dragend", clear], [window, "dragend", clear], [window, "blur", clear],
      [view, "dragend", clear],
      [box, "dragover", dragOver], [box, "dragleave", leave], [box, "drop", nativeDrop],
    ];
    handlers.forEach(([el, type, handler]) => el.addEventListener(type, handler));
    return () => {
      active = false;
      clear();
      handlers.forEach(([el, type, handler]) => el.removeEventListener(type, handler));
    };
  }, [p.id, root]);
}
