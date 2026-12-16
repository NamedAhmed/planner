import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUpRight, Check, Download, Eraser, Hand, ImagePlus, Minus, MousePointer2,
  PenLine, Redo2, Square, Trash2, Type, Undo2, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { uid } from "./model.js";
import { arrowPoints, exportSketch } from "./drawing.js";
import { boardPoint, changeBoard, placeItems } from "./panels/boardModel.js";
import BoardItems, { legacyImage, transform } from "./panels/BoardItems.jsx";
import BoardPages from "./panels/BoardPages.jsx";
import { emit, imageType, prepareDrop } from "./panels/drop.js";
import { openAsset, showTask } from "./panels/assets.jsx";
import { safeURL } from "./panels/urls.js";

const tools = [
  [MousePointer2, "select", "Select and resize"], [Hand, "pan", "Pan"],
  [PenLine, "pen", "Draw"], [Minus, "line", "Straight line"],
  [Square, "box", "Rectangle"], [ArrowUpRight, "arrow", "Arrow"],
  [Type, "text", "Text label"], [Eraser, "erase", "Erase object"],
];
function payloadFor(a) {
  if (a.kind === "task") return { kind: "task", id: a.taskId, title: a.title };
  if (a.kind === "text") return { kind: "text", title: a.text };
  if (a.kind !== "stroke") return a;
}
const initialView = { x: 0, y: 0, zoom: 1 };
const viewBox = ({ x, y, zoom }) => [x, y, 900 / zoom, 460 / zoom].join(" ");

export default function Sketch({ p, patch, say, board }) {
  const [tool, choose] = useState("pen");
  const [color, ink] = useState("#ffcd78");
  const [label, place] = useState(null);
  const [selected, select] = useState(null);
  const [view, setView] = useState(initialView);
  const [past, record] = useState([]);
  const [redo, saveRedo] = useState([]);
  const svg = useRef(), file = useRef(), gesture = useRef(), preview = useRef(), frame = useRef();
  const latest = useRef();
  const previous = useRef(board);
  const localItems = useRef();
  useLayoutEffect(() => {
    latest.current = p;
    return () => { latest.current = null; };
  });
  // A drop may come from a tab or another panel, outside this editor's controls.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = board;
    if (board.items !== localItems.current && board.items.length > before.items.length) {
      record((history) => [...history.slice(-49), before]);
      saveRedo([]);
      select(null);
      choose("select");
    }
  }, [board]);
  function save(change) {
    localItems.current = change.items;
    patch(changeBoard(p, change));
  }
  const item = (id) => board.items.find((a) => a.id === id) ||
    (id === "legacy" && !board.legacyEdited ? legacyImage : null);

  function commit(change) {
    record([...past.slice(-49), board]);
    saveRedo([]);
    save(change);
    select(null);
  }
  function replace(a, next) {
    if (a === legacyImage) {
      commit({ legacyEdited: true, items: next ? [next, ...board.items] : board.items });
    } else {
      commit({ items: next ? board.items.map((b) => b.id === a.id ? next : b) : board.items.filter((b) => b.id !== a.id) });
    }
  }
  function undo() {
    if (!past.length && !board.items.length) return;
    saveRedo([...redo, board]);
    save(past.length ? { legacyEdited: false, ...past.at(-1) } : { items: board.items.slice(0, -1) });
    record(past.slice(0, -1));
    select(null);
  }
  function restore() {
    if (!redo.length) return;
    record([...past, board]);
    save(redo.at(-1));
    saveRedo(redo.slice(0, -1));
    select(null);
  }
  useEffect(() => {
    const clear = () => { record([]); saveRedo([]); select(null); place(null); };
    window.addEventListener("storage", clear);
    return () => window.removeEventListener("storage", clear);
  }, []);

  async function upload(files) {
    const images = Array.from(files).filter((a) => imageType.test(a.type));
    if (!images.length) return say("Choose a PNG, JPEG, GIF, WebP or AVIF image.");
    try {
      const assets = await prepareDrop(p.id, "sketch", images.map((file) => ({ kind: "file", file })));
      if (!latest.current) return;
      const next = placeItems(latest.current, assets, { x: view.x + 450 / view.zoom, y: view.y + 230 / view.zoom });
      patch(next);
    } catch {
      say("Couldn’t load that image");
    }
  }
  useEffect(() => {
    function paste(e) {
      if (!e.clipboardData?.files.length || e.target.closest?.("input, textarea, [contenteditable=true]")) return;
      e.preventDefault();
      upload(e.clipboardData.files);
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [view, p.id]);

  function zoomBy(factor, point) {
    setView((v) => {
      const zoom = Math.max(0.25, Math.min(6, v.zoom * factor));
      const cx = point?.x ?? v.x + 450 / v.zoom, cy = point?.y ?? v.y + 230 / v.zoom;
      return { zoom, x: cx - (cx - v.x) * v.zoom / zoom, y: cy - (cy - v.y) * v.zoom / zoom };
    });
  }
  useEffect(() => {
    const el = svg.current;
    const wheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY / 300), boardPoint(el, e.clientX, e.clientY));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  function begin(e) {
    if (gesture.current || ![0, 1].includes(e.button) || label) return;
    e.preventDefault();
    svg.current.closest(".sketchpad").focus({ preventScroll: true });
    const { x, y } = boardPoint(svg.current, e.clientX, e.clientY);
    const resizing = e.target.hasAttribute("data-resize");
    const node = resizing ? selected?.node : e.target.closest("[data-item]");
    const a = item(node?.dataset.item);
    const mode = e.button === 1 ? "pan" : tool;
    if (mode === "erase") {
      if (a) replace(a, null);
      return;
    }
    if (mode === "text") {
      place(a?.kind === "text" ? a : { x, y, color, kind: "text" });
      return;
    }
    const d = { id: e.pointerId, x, y, mode, startX: e.clientX, startY: e.clientY };
    if (mode === "select" && a) {
      const bounds = node.getBBox();
      const selection = { node, bounds, a };
      select(selection);
      Object.assign(d, selection, { resizing, payload: payloadFor(a) });
    } else {
      select(null);
      if (mode === "select") d.mode = "pan";
      if (d.mode === "pan") d.unit = 1 / svg.current.getScreenCTM().a;
      else d.line = x + "," + y + " " + (x + 1) + "," + y;
    }
    svg.current.setPointerCapture(e.pointerId);
    gesture.current = d;
  }

  // Only touch the active SVG element while dragging. Persist once on release.
  function move(e) {
    const d = gesture.current;
    if (!d || d.id !== e.pointerId) return;
    if (d.mode === "pan") {
      d.view = { ...view, x: view.x - (e.clientX - d.startX) * d.unit, y: view.y - (e.clientY - d.startY) * d.unit };
      svg.current.setAttribute("viewBox", viewBox(d.view));
      return;
    }
    const { x, y } = boardPoint(svg.current, e.clientX, e.clientY);
    if (d.mode === "select") {
      const { a, bounds: b } = d;
      const dx = x - d.x, dy = y - d.y;
      const ax = a.x || 0, ay = a.y || 0;
      if (d.resizing) {
        const sx = a.sx || 1, sy = a.sy || 1;
        const w = Math.max(b.width, 1), h = Math.max(b.height, 1);
        const scale = Math.max(0.08, 1 + (dx * w * sx + dy * h * sy) / ((w * sx) ** 2 + (h * sy) ** 2));
        d.next = { ...a, x: ax + b.x * sx * (1 - scale), y: ay + b.y * sy * (1 - scale), sx: sx * scale, sy: sy * scale };
      } else {
        d.next = { ...a, x: ax + dx, y: ay + dy };
        if (d.payload && !svg.current.contains(document.elementFromPoint(e.clientX, e.clientY))) {
          emit("dragmove", e, d.payload);
          d.outside = true;
        } else if (d.outside) {
          emit("dragend", e);
          d.outside = false;
        }
      }
      d.node.setAttribute("transform", transform(d.next));
      frame.current?.setAttribute("transform", transform(d.next));
      return;
    }
    if (d.mode === "box") d.line = [[d.x, d.y], [x, d.y], [x, y], [d.x, y], [d.x, d.y]].join(" ");
    else if (d.mode === "arrow") d.line = arrowPoints(d.x, d.y, x, y);
    else if (d.mode === "line") d.line = [[d.x, d.y], [x, y]].join(" ");
    else d.line += " " + x + "," + y;
    if (!preview.current.firstChild) {
      preview.current.append(document.createElementNS("http://www.w3.org/2000/svg", "polyline"));
    }
    preview.current.firstChild.setAttribute("points", d.line);
  }

  function finish(e, cancel = false) {
    const d = gesture.current;
    if (!d || d.id !== e.pointerId) return;
    gesture.current = null;
    if (d.mode === "pan") {
      if (!cancel && d.view) setView(d.view);
      else svg.current.setAttribute("viewBox", viewBox(view));
    } else if (d.mode === "select") {
      d.node.setAttribute("transform", transform(d.a));
      frame.current?.setAttribute("transform", transform(d.a));
      if (d.outside) {
        if (!cancel && document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-drop]")?.dataset.drop !== "sketch")
          emit("drop", e, d.payload);
        emit("dragend", e);
      } else if (!cancel && d.next) {
        replace(d.a, d.next);
        select({ node: d.node, bounds: d.bounds, a: d.next });
      }
    } else {
      preview.current.replaceChildren();
      if (!cancel) commit({ items: [...board.items, { id: uid(), kind: "stroke", points: d.line, color }] });
    }
  }

  const b = selected?.bounds;
  const handle = selected ? 10 / (selected.a.sx || 1) / view.zoom : 0;
  return (
    <div className="sketchpad" tabIndex={0}
      onKeyDown={(e) => {
        if (e.target.matches("input")) return;
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          e.stopPropagation();
          if (e.shiftKey) restore(); else undo();
        } else if (e.key === "Escape") select(null);
        else if (selected && (e.key === "Delete" || e.key === "Backspace")) {
          e.preventDefault();
          replace(selected.a, null);
        }
      }}>
      <BoardPages p={p} patch={patch} board={board} />
      <div className="drawingview">
        <svg ref={svg} viewBox={viewBox(view)} aria-label="Sketch area" className={tool === "select" ? "selecting" : ""}
          style={{ width: "100%", height: "100%", touchAction: "none", cursor: tool === "pan" ? "grab" : tool === "select" ? "default" : "crosshair" }}
          onPointerDown={begin} onPointerMove={move} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)}
          onDoubleClick={(e) => {
            const a = item(e.target.closest("[data-item]")?.dataset.item);
            if (!a || tool !== "select") return;
            if (a.kind === "text") place(a);
            if (a.kind === "task") showTask(a.taskId);
            if (a.kind === "file") openAsset(p.id, a, say);
            if (a.kind === "link" && safeURL(a.url)) window.open(a.url, "_blank", "noopener,noreferrer");
          }}>
          <BoardItems p={p} board={board} />
          <g data-editor="" ref={preview} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" />
          {selected && (
            <g ref={frame} data-editor="" transform={transform(selected.a)}>
              <rect x={b.x - 4} y={b.y - 4} width={b.width + 8} height={b.height + 8} stroke="var(--accent)"
                fill="none" vectorEffect="non-scaling-stroke" pointerEvents="none" />
              <circle data-resize="" cx={b.x + b.width + 4} cy={b.y + b.height + 4} r={handle}
                fill="var(--accent)" style={{cursor:"nwse-resize"}} />
            </g>
          )}
        </svg>
        {!board.items.length && <span>Draw or drop an image</span>}
      </div>
      {label ? (
        <form className="inline sketchlabel" onSubmit={(e) => {
          e.preventDefault();
          const text = e.target.elements.label.value.trim();
          if (!text) return;
          if (label.id) replace(label, { ...label, text });
          else commit({ items: [...board.items, { ...label, id: uid(), text }] });
          place(null);
        }}>
          <input name="label" placeholder="Label" aria-label="Whiteboard label" defaultValue={label.text || ""}
            autoFocus required onKeyDown={(e) => { if (e.key === "Escape") place(null); }} />
          <button title="Save label"><Check /></button>
          <button type="button" title="Cancel label" onClick={() => place(null)}><X /></button>
        </form>
      ) : (
        <div className="drawtools">
          {tools.map(([Icon, id, title]) => (
            <button key={id} title={title} aria-label={title} aria-pressed={tool === id}
              onClick={() => { choose(id); select(null); }}><Icon /></button>
          ))}
          <label title="Ink colour" style={{ background: color }}>
            <input type="color" aria-label="Ink colour" value={color} onChange={(e) => ink(e.target.value)} />
          </label>
          <button title="Upload reference" onClick={() => file.current.click()}><ImagePlus /></button>
          <input type="file" hidden multiple ref={file} accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
            onChange={(e) => { if (e.target.files.length) upload(e.target.files); e.target.value = ""; }} />
          {selected && <button title="Delete selection" onClick={() => replace(selected.a, null)}><Trash2 /></button>}
          <div className="spacer" />
          <button title="Undo stroke" disabled={!past.length && !board.items.length} onClick={undo}><Undo2 /></button>
          <button title="Redo stroke" disabled={!redo.length} onClick={restore}><Redo2 /></button>
          <button title="Zoom out" disabled={view.zoom <= 0.25} onClick={() => zoomBy(0.8)}><ZoomOut /></button>
          <button title="Zoom in" disabled={view.zoom >= 6} onClick={() => zoomBy(1.25)}><ZoomIn /></button>
          <button title="Download whiteboard" onClick={async () => {
            try { await exportSketch(svg.current, p.name); }
            catch { say("Couldn’t export this drawing"); }
          }}><Download /></button>
        </div>
      )}
    </div>
  );
}
