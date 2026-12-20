import { useCursorSpace } from "./sync/live.jsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, Ellipsis, Maximize, Maximize2, Move, RotateCw, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { uid } from "./model.js";
import { exportSketch } from "./drawing.js";
import { between, boardPoint, center, changeBoard, cloneItems, contains, endpoints,
  expand, layout, moveItem, placeItems, snap, targetAt, union } from "./panels/boardModel.js";
import BoardItems, { connector, legacyImage, transform } from "./panels/BoardItems.jsx";
import BoardPages, { Button, Dock } from "./panels/BoardPages.jsx";
import { emit, imageType, prepareDrop } from "./panels/drop.js";
import { openAsset, useAsset } from "./panels/assets.jsx";
import { safeURL } from "./panels/urls.js";
import { wheelHandler, zoomAround } from "./panels/viewport.js";
import DotGrid from "./panels/DotGrid.jsx";
import "./whiteboard.css";
import { useInk } from "./sync/useInk";
import { applyChange } from "./sync/changes";

const editable = a => ["text", "sticky", "box", "ellipse", "diamond", "frame"].includes(a?.kind);
const shortcuts = { v: "select", h: "pan", p: "pen", e: "erase", t: "text", n: "sticky",
  a: "arrow", f: "frame", r: "box", o: "ellipse", l: "line" };
const clipType = "application/x-planner-board";
let clipboard;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const ids = items => items.map(a => a.id);

function payloadFor(a, p) {
  if (a.kind === "task") return { kind: "task", id: a.taskId, title: p.tasks.find(t => t.id === a.taskId)?.title };
  if (editable(a) && a.text) return { kind: "text", title: a.text };
  if (["image", "file", "link"].includes(a.kind)) return a;
}

function fit(area, size) {
  if (!area) return { x: 450, y: 230, zoom: clamp(size.w / 840, .65, 1) };
  return { ...center(area), zoom: clamp(Math.min((size.w - 56) / Math.max(1, area.width),
    (size.h - 120) / Math.max(1, area.height + 24)), .015, 1) };
}
function viewport({ x, y, zoom }, size) {
  return [x - size.w / zoom / 2, y - (size.h - 46) / zoom / 2, size.w / zoom, size.h / zoom].join(" ");
}
const zoomAt = zoomAround;

function TextEditor({ item, view, size, submit, cancel }) {
  const finished = useRef(false);
  const sticky = item.kind === "sticky";
  const width = Math.min(size.w - 20, Math.max(180, (item.width || 260) * (item.sx || 1) * view.zoom));
  const height = Math.min(size.h - 20, sticky ? 128 : 76);
  const x = (item.x - view.x) * view.zoom + size.w / 2;
  const y = (item.y - view.y) * view.zoom + (size.h - 46) / 2;
  return <textarea aria-label="Whiteboard label" autoFocus className="wb-editor"
    style={{ width, height, left: clamp(x, 10, size.w - width - 10),
      top: clamp(y - (item.kind === "text" ? 24 : 0), 10, size.h - height - 10) }}
    placeholder={sticky ? "Write a note" : "Type here"} defaultValue={item.text || ""}
    onFocus={e => e.target.select()} onBlur={e => {
      if (!finished.current) submit(e.target.value.trim());
    }} onKeyDown={e => {
      e.stopPropagation();
      if (e.nativeEvent.isComposing) return;
      if (e.key === "Escape") { finished.current = true; cancel(); }
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.target.blur(); }
    }} />;
}

export default function Sketch({ p, patch, say, board, close, peers }) {
  const [previews, sendInk] = useInk(p.id, board.id, !!peers?.length);
  const [tool, setTool] = useState("select");
  const [color, ink] = useState("var(--accent)");
  const [label, edit] = useState(null);
  const [picked, select] = useState([]);
  const [menu, show] = useState("");
  const [size, resize] = useState({ w: 900, h: 460 });
  const [camera, pan] = useState(null);
  const [overlay, draw] = useState(null);
  const [past, record] = useState([]);
  const [redo, future] = useState([]);
  const root = useRef(), svg = useRef(), file = useRef(), gesture = useRef(), space = useRef(false);
  const touches = useRef(new Map()), latest = useRef();
  const legacy = useAsset(p.id, board.id === "home" && !board.legacyEdited ? legacyImage : null);
  const items = useMemo(() => legacy ? [legacyImage, ...board.items] : board.items, [board.items, legacy]);
  const { index, boxes, area } = useMemo(() => layout(items), [items]);
  const selected = picked.map(id => index.get(id)).filter(Boolean);
  const boxFor = list => union(list.map(id => boxes.get(id)).filter(Boolean));
  const selection = boxFor(picked);
  const single = selected.length === 1 && selected[0];
  // A distant stroke from a peer must not move the camera.
  const initialArea = useRef(area);
  const drawing = useRef();
  const boardSpace = "board:" + board.id;
  const cx = size.w / 2, cy = (size.h - 46) / 2;
  const view = camera || fit(initialArea.current, size);
  useCursorSpace(boardSpace, drawing, (e, rect) => ({
    x: (e.clientX - rect.left - cx) / view.zoom + view.x,
    y: (e.clientY - rect.top - cy) / view.zoom + view.y,
  }), (x, y) => ({
    x: (x - view.x) * view.zoom + cx,
    y: (y - view.y) * view.zoom + cy,
  }));
  const focus = () => root.current?.focus({ preventScroll: true });
  const toggle = name => { show(menu === name ? "" : name); focus(); };
  function choose(next) { setTool(next); select([]); show(""); focus(); }
  function reset() { choose("select"); edit(null); }
  // An open toolbar menu closes on any way out: a press outside the whiteboard,
  // Escape anywhere, or the window losing focus. Presses inside are handled above.
  useEffect(() => {
    if (!menu) return;
    const doc = root.current?.ownerDocument || document, view = doc.defaultView;
    const close = () => show("");
    const outside = (e) => { if (!root.current?.contains(e.target)) close(); };
    const key = (e) => { if (e.key === "Escape") close(); };
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("keydown", key);
    view.addEventListener("blur", close);
    return () => {
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("keydown", key);
      view.removeEventListener("blur", close);
    };
  }, [menu]);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      if (w && h) resize({ w, h });
    });
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    latest.current = { p, view, size, label, patch };
    return () => { latest.current = null; };
  });

  useEffect(() => {
    function dropped({ detail: { project, before, after } }) {
      if (project !== p.id || before.id !== board.id) return;
      record(h => [...h.slice(-49), { before, after }]);
      future([]); select([]); setTool("select");
    }
    window.addEventListener("planner:boarddrop", dropped);
    return () => window.removeEventListener("planner:boarddrop", dropped);
  }, [p.id, board.id]);

  function save(next, tasks) {
    patch({ ...changeBoard(p, { items: next.items, legacyEdited: !!next.legacyEdited }),
      ...(tasks && { tasks }) });
  }
  function commit(next, selection = [], created, before = board) {
    const after = { items: next, legacyEdited: !!legacy || board.legacyEdited };
    record(h => [...h.slice(-49), { before, after, created }]);
    future([]); select(selection); show("");
    if (!camera) pan(view);
    save(after, created && [...p.tasks, ...created]);
  }
  function undo(forward = false) {
    const entry = (forward ? redo : past).at(-1);
    if (!entry) return;
    const { before, after, created } = entry;
    let tasks;
    if (created) {
      // Keep tasks that were subsequently edited in the plan.
      tasks = forward ? [...p.tasks, ...created.filter(t => !p.tasks.some(s => s.id === t.id))]
        : applyChange(p.tasks, created, []);
    }
    record(forward ? [...past, entry] : past.slice(0, -1));
    future(forward ? redo.slice(0, -1) : [...redo, entry]);
    const [from, to] = forward ? [before, after] : [after, before];
    save({ ...to, items: applyChange(board.items, from.items, to.items) }, tasks);
    reset();
  }
  function erase(list = picked) {
    const removed = new Set(list);
    const detach = (point, pos) => removed.has(point.id) ? pos : point;
    commit(items.filter(a => !removed.has(a.id)).map(a => {
      if (a.kind !== "arrow" || !(removed.has(a.start.id) || removed.has(a.end.id))) return a;
      const [start, end] = endpoints(a, index);
      return { ...a, start: detach(a.start, start), end: detach(a.end, end) };
    }));
  }
  function update(fn) {
    const set = new Set(picked);
    commit(items.map(a => set.has(a.id) ? fn(a) : a), picked);
  }
  function group(on) {
    const group = on ? uid() : null;
    update(a => ({ ...a, group }));
  }
  function layer(front) {
    const rest = items.filter(a => !picked.includes(a.id));
    commit(front ? [...rest, ...selected] : [...selected, ...rest], picked);
  }
  function insert(additions, selectAll = true) {
    setTool("select");
    commit([...items, ...additions], selectAll ? ids(additions) : []);
    focus();
  }
  function insertTemplate(pattern) {
    const b = layout(pattern).area;
    const x = area ? area.x + area.width + 80 : view.x - b.width / 2;
    const y = view.y - b.height / 2;
    const next = pattern.map(a => moveItem(a, x - b.x, y - b.y));
    insert(next, false);
    pan(fit(layout(next).area, size));
  }
  function copySelection() {
    const set = new Set(expand(items, picked, boxes, true));
    return items.filter(a => set.has(a.id)).map(a => {
      if (a.kind !== "arrow") return a;
      const [start, end] = endpoints(a, index);
      return { ...a, start: set.has(a.start.id) ? a.start : start, end: set.has(a.end.id) ? a.end : end };
    });
  }
  function duplicate() { insert(cloneItems(copySelection(), 24 / view.zoom, 24 / view.zoom)); }
  function convert(tag) {
    const tasks = [];
    const next = items.map(a => {
      if (!picked.includes(a.id) || a.kind !== "sticky" || !a.text.trim()) return a;
      const task = { id: uid(), title: a.text.trim(), tag, status: 0, description: "", steps: [],
        assignee: "", priority: 0, links: [] };
      tasks.push(task);
      return { id: a.id, group: a.group || null, kind: "task", taskId: task.id,
        x: a.x, y: a.y, width: a.width, height: 86, sx: a.sx || 1, sy: a.sy || 1 };
    });
    if (tasks.length) commit(next, [], tasks);
    focus();
  }
  function submit(text) {
    const a = label;
    reset();
    if (!text && (!a.id || a.kind === "text")) return;
    if (a.id) {
      if (text !== a.text) commit(items.map(b => b.id === a.id ? { ...b, text } : b), [a.id]);
    } else insert([{ ...a, id: uid(), text }]);
  }
  async function upload(files) {
    const images = Array.from(files).filter(a => imageType.test(a.type));
    if (!images.length) return say("Choose a PNG, JPEG, GIF, WebP or AVIF image");
    try {
      const assets = await prepareDrop(p.id, "sketch", images.map(file => ({ kind: "file", file })));
      if (!latest.current) return;
      const current = latest.current;
      const change = placeItems(current.p, assets, current.view);
      const before = current.p.boards?.find(b => b.id === board.id) || board;
      const after = change.boards.find(b => b.id === board.id);
      record(h => [...h.slice(-49), { before, after }]);
      future([]);
      current.patch(change);
      reset();
    } catch { say("Couldn’t load that image"); }
  }

  function copy(e, cut) {
    if (!selected.length || e.target.closest("input,textarea")) return;
    e.preventDefault();
    const content = copySelection();
    clipboard = { project: p.id, content, token: uid(), count: 0 };
    e.clipboardData.setData(clipType, clipboard.token);
    e.clipboardData.setData("text/plain", content.map(a =>
      a.text || p.tasks.find(t => t.id === a.taskId)?.title || a.name || a.kind).join("\n"));
    if (cut) erase(ids(content));
  }
  function paste(e) {
    if (e.target.closest("input,textarea,[contenteditable=true]")) return;
    const data = e.clipboardData;
    e.preventDefault();
    if (clipboard?.project === p.id && data.getData(clipType) === clipboard.token) {
      const b = center(layout(clipboard.content).area);
      const offset = ++clipboard.count * 24 / view.zoom;
      const near = Math.abs(b.x - view.x) * view.zoom < size.w / 2 && Math.abs(b.y - view.y) * view.zoom < size.h / 2;
      insert(cloneItems(clipboard.content, near ? offset : view.x - b.x, near ? offset : view.y - b.y));
    } else if (data.files.length) upload(data.files);
    else if (data.getData("text/plain").trim()) {
      insert([{ id: uid(), kind: "text", text: data.getData("text/plain").trim(), x: view.x, y: view.y, color }]);
    }
  }
  useEffect(() => {
    const el = svg.current;
    // Any plain wheel zooms toward the pointer; shift+wheel pans sideways. One update per frame.
    const wheel = wheelHandler(({ factor, dx, clientX, clientY }) => {
      if (gesture.current || !latest.current || latest.current.label) return;
      const point = boardPoint(el, clientX, clientY);
      pan(v => {
        let current = v || latest.current.view;
        if (dx) current = { ...current, x: current.x + dx / current.zoom };
        return factor === 1 ? current : zoomAt(current, factor, point);
      });
    });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function keyDown(e) {
    if (e.target.closest("input,textarea,select") || gesture.current) return;
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (k === "escape") reset();
    else if (ctrl && (k === "z" || k === "y")) undo(k === "y" || e.shiftKey);
    else if (ctrl && k === "a") { choose("select"); select(ids(items)); }
    else if (ctrl && k === "d" && selected.length) duplicate();
    else if (ctrl && k === "g" && selected.length) group(!e.shiftKey);
    else if (ctrl) return;
    else if (k === " " && e.target === root.current) space.current = true;
    else if (k === "1") pan(fit(area, size));
    else if (k === "0") pan({ ...view, zoom: 1 });
    else if (k === "=" || k === "+" || k === "-") pan(zoomAt(view, k === "-" ? .8 : 1.25));
    else if (shortcuts[k]) choose(shortcuts[k]);
    else if (!selected.length) return;
    else if (k === "backspace" || k === "delete") erase();
    else if (k === "[" || k === "]") layer(k === "]");
    else if (k === "enter" && editable(single)) edit(single);
    else if (k.startsWith("arrow")) {
      const step = e.shiftKey ? 10 : 1;
      const dx = k === "arrowleft" ? -step : k === "arrowright" ? step : 0;
      const dy = k === "arrowup" ? -step : k === "arrowdown" ? step : 0;
      const moving = new Set(expand(items, picked, boxes, true));
      commit(items.map(a => moving.has(a.id) ? moveItem(a, dx, dy) : a), picked);
    } else return;
    e.preventDefault(); e.stopPropagation();
  }

  // Capture the affected nodes once. Drag frames only touch their transforms
  // and any connectors attached to them. Persist one edit on release.
  function prepareMove(d, list, resize, endpoint) {
    const moving = new Set(expand(items, list, boxes, true));
    const nodes = new Map(Array.from(svg.current.querySelectorAll("[data-item]"), n => [n.dataset.item, n]));
    const arrows = items.filter(a => a.kind === "arrow" &&
      (moving.has(a.id) || moving.has(a.start.id) || moving.has(a.end.id)));
    const others = items.filter(a => !moving.has(a.id) && a.kind !== "arrow").map(a => boxes.get(a.id));
    Object.assign(d, { mode: "move", list, resize, endpoint, nodes, arrows, others, box: boxFor(list),
      moving: items.filter(a => moving.has(a.id)), preview: new Map(index),
      payload: !resize && !endpoint && list.length === 1 && payloadFor(d.item, p) });
  }
  function renderMove(d, map) {
    for (const a of d.moving) {
      if (a.kind !== "arrow" && map.has(a.id)) d.nodes.get(a.id)?.setAttribute("transform", transform(map.get(a.id)));
    }
    for (const a of d.arrows) {
      if (map.has(a.id)) d.nodes.get(a.id)?.firstChild.setAttribute("points", connector(map.get(a.id), map));
    }
  }
  function startTransform(e, control) {
    if (gesture.current || e.button !== 0) return;
    e.preventDefault();
    focus();
    const point = boardPoint(svg.current, e.clientX, e.clientY);
    const d = { id: e.pointerId, point, control, item: selected[0], clientX: e.clientX, clientY: e.clientY };
    prepareMove(d, picked);
    d.payload = null;
    gesture.current = d;
    svg.current.setPointerCapture(e.pointerId);
  }
  function begin(e) {
    if (![0, 1].includes(e.button) || label) return;
    e.preventDefault();
    focus(); show("");
    const el = svg.current;
    const point = boardPoint(el, e.clientX, e.clientY);
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      if (touches.current.size === 2) {
        const [a, b] = touches.current.values();
        const mid = center(between(a, b));
        const old = gesture.current;
        if (old?.mode === "move") renderMove(old, index);
        if (old?.sent) cancelStroke(old);
        if (old?.outside) emit("dragend", e);
        draw(null);
        gesture.current = { mode: "pinch", mid, view, anchor: boardPoint(el, mid.x, mid.y),
          distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
        return;
      }
    }
    if (gesture.current) return;
    const resize = e.target.hasAttribute("data-resize"), endpoint = e.target.dataset.endpoint;
    const item = resize || endpoint ? selected[0] : index.get(e.target.closest("[data-item]")?.dataset.item);
    const mode = e.button === 1 || space.current ? "pan" : tool;
    if (mode === "erase") { if (item) erase([item.id]); return; }
    if (mode === "text" || mode === "sticky") {
      edit(item?.kind === mode ? item : mode === "sticky"
        ? { kind: mode, color, x: point.x - 90, y: point.y - 74, width: 180, height: 148 }
        : { kind: mode, color: "currentColor", ...point });
      return;
    }
    const d = { id: e.pointerId, point, mode, item, view, clientX: e.clientX, clientY: e.clientY,
      status: e.target.closest("[data-status]")?.dataset.status, shift: e.shiftKey };
    if (mode === "select" && item) {
      const set = expand(items, [item.id], boxes);
      if (e.shiftKey && picked.includes(item.id) && !resize && !endpoint) {
        select(picked.filter(id => !set.includes(id))); return;
      }
      const list = picked.includes(item.id) ? picked : e.shiftKey ? [...picked, ...set] : set;
      select(list);
      prepareMove(d, list, resize, endpoint);
    } else if (mode === "select") {
      d.mode = "marquee";
      d.base = e.shiftKey ? picked : [];
      select(d.base);
    } else if (mode === "arrow") {
      d.start = targetAt(items, point, 10 / view.zoom);
    } else if (mode === "pen" || mode === "line") {
      d.strokeId = uid();
      d.lastSample = performance.now();
      d.points = [[point.x, point.y], [point.x + .25, point.y]].join(" ");
    }
    el.setPointerCapture(e.pointerId);
    gesture.current = d;
  }
  function drag(e, d, point) {
    let dx = point.x - d.point.x, dy = point.y - d.point.y, scale = 1, guides = [];
    const b = d.box;
    if (d.payload) {
      const outside = !svg.current.contains(document.elementFromPoint(e.clientX, e.clientY));
      if (outside) emit("dragmove", e, d.payload);
      else if (d.outside) emit("dragend", e);
      d.outside = outside;
    }
    if (d.endpoint) {
      const target = targetAt(items, point, 12 / view.zoom, d.item[d.endpoint === "start" ? "end" : "start"].id);
      const next = { ...d.item, [d.endpoint]: target };
      d.preview.set(next.id, next);
      draw({ ends: endpoints(next, d.preview), target: boxes.get(target.id) });
    } else {
      let degrees = 0;
      const origin = d.control ? center(b) : b;
      if (d.control === "Rotate" || d.control === "Scale") {
        const x = d.point.x - origin.x, y = d.point.y - origin.y;
        if (d.control === "Rotate") {
          degrees = (Math.atan2(y + dy, x + dx) - Math.atan2(y, x)) * 180 / Math.PI;
          if (e.shiftKey) degrees = Math.round(degrees / 15) * 15;
        } else {
          scale = Math.max(.08, Math.hypot(x + dx, y + dy) / Math.max(1, Math.hypot(x, y)));
        }
        dx = dy = 0;
      } else if (d.resize) {
        scale = Math.max(.08, 1 + (dx * b.width + dy * b.height) / Math.max(1, b.width ** 2 + b.height ** 2));
        dx = dy = 0;
      } else if (!e.altKey && !d.outside) {
        ({ dx, dy, guides } = snap(b, d.others, dx, dy, 5 / view.zoom));
      }
      for (let a of d.moving) {
        if (a.kind === "arrow" && d.moving.length === 1) {
          const [start, end] = endpoints(a, index);
          a = { ...a, start, end };
        }
        d.preview.set(a.id, moveItem(a, dx, dy, scale, origin, degrees));
      }
      if (d.control) {
        const { area } = layout(d.list.map(id => d.preview.get(id)));
        draw({ guides, box: area });
      } else draw({ guides, box: { x: b.x + dx, y: b.y + dy, width: b.width * scale, height: b.height * scale } });
    }
    renderMove(d, d.preview);
  }
  function move(e) {
    const d = gesture.current;
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (d?.mode === "pinch") {
      const [a, b] = touches.current.values();
      if (!b) return;
      const mid = center(between(a, b));
      const next = zoomAt(d.view, Math.hypot(b.x - a.x, b.y - a.y) / d.distance, d.anchor);
      pan({ ...next, x: next.x - (mid.x - d.mid.x) / next.zoom, y: next.y - (mid.y - d.mid.y) / next.zoom });
      return;
    }
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.clientX, dy = e.clientY - d.clientY;
    if (!d.moved && Math.hypot(dx, dy) < 3 && d.mode !== "pen") return;
    d.moved = true;
    if (d.mode === "pan") {
      pan({ ...d.view, x: d.view.x - dx / d.view.zoom, y: d.view.y - dy / d.view.zoom });
      return;
    }
    const point = boardPoint(svg.current, e.clientX, e.clientY);
    const b = between(d.point, point);
    if (d.mode === "move") drag(e, d, point);
    else if (d.mode === "marquee") {
      d.region = b; draw({ region: b });
    } else if (d.mode === "pen" || d.mode === "line") {
      d.points = (d.mode === "pen" ? d.points : [d.point.x, d.point.y]) + " " + [point.x, point.y];
      draw({ points: d.points });
      // Sample long gestures under one id. Release always sends the last
      // point and records a single local undo entry.
      if (peers?.length && performance.now() - d.lastSample >= 120) {
        d.lastSample = performance.now();
        d.sent = true;
        sendInk(d.strokeId, d.points, color);
      }
    } else if (d.mode === "arrow") {
      const end = targetAt(items, point, 12 / view.zoom, d.start.id);
      d.next = { kind: "arrow", color, start: d.start, end };
      draw({ points: connector(d.next, index), target: boxes.get(end.id) });
    } else {
      d.next = { ...b, kind: d.mode, color, text: d.mode === "frame" ? "Frame" : "",
        width: Math.max(32, b.width), height: Math.max(32, b.height) };
      draw({ shape: d.next });
    }
  }

  function withStroke(d) {
    const stroke = { id: d.strokeId, kind: "stroke", points: d.points, color };
    return index.has(d.strokeId) ? items.map(a => a.id === d.strokeId ? stroke : a) : [...items, stroke];
  }
  function cancelStroke(d) {
    sendInk(d.strokeId, "", color);
  }
  function finish(e, cancelled = false) {
    touches.current.delete(e.pointerId);
    const d = gesture.current;
    if (!d) return;
    if (d.mode === "pinch") {
      if (!touches.current.size) gesture.current = null;
      return;
    }
    if (d.id !== e.pointerId) return;
    gesture.current = null;
    draw(null);
    if (d.mode === "move") {
      if (d.moved) renderMove(d, index);
      if (d.outside) {
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        const target = hit?.closest("[data-drop]"), part = hit?.closest("[data-section]");
        if (!cancelled && part && d.payload?.kind === "task") {
          patch({ tasks: p.tasks.map(t => t.id === d.payload.id ? { ...t, tag: part.dataset.section } : t) });
        } else if (!cancelled && target && target.dataset.drop !== "sketch") emit("drop", e, d.payload);
        emit("dragend", e);
      } else if (!cancelled && d.moved) {
        const moving = new Set(d.moving.map(a => a.id));
        commit(items.map(a => moving.has(a.id) ? d.preview.get(a.id) : a), d.list);
      } else if (!cancelled && !d.control && !d.shift && !d.resize && !d.endpoint && d.item.kind === "task") {
        const id = d.item.taskId;
        if (d.status) {
          patch({ tasks: p.tasks.map(t => t.id === id ? { ...t, status: ((t.status || 0) + 1) % 3 } : t) });
        } else if (p.tasks.some(t => t.id === id)) {
          close?.();
          window.dispatchEvent(new CustomEvent("planner:opentask", { detail: { id } }));
        }
      }
      return;
    }
    if (cancelled && d.sent) cancelStroke(d);
    if (cancelled || d.mode === "pan") return;
    if (d.mode === "marquee") {
      if (d.region) {
        const hits = items.filter(a => contains(d.region, boxes.get(a.id)));
        select(expand(items, [...d.base, ...ids(hits)], boxes));
      }
    } else if (d.points) {
      commit(withStroke(d));
      if (d.sent) setTimeout(() => cancelStroke(d), 180);
    } else if (d.next) insert([{ ...d.next, id: uid() }]);
    else if (d.mode !== "arrow") {
      const frame = d.mode === "frame";
      const width = frame ? 360 : 164, height = frame ? 220 : 100;
      insert([{ kind: d.mode, id: uid(), color, text: frame ? "Frame" : "",
        x: d.point.x - width / 2, y: d.point.y - height / 2, width, height }]);
    }
  }
  function doubleClick(e) {
    if (tool !== "select") return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const item = index.get(hit?.closest("[data-item]")?.dataset.item);
    if (!item) edit({ kind: "text", color: "currentColor", ...boardPoint(svg.current, e.clientX, e.clientY) });
    else if (editable(item)) edit(item);
    else if (item.kind === "file") openAsset(p.id, item, say);
    else if (item.kind === "link" && safeURL(item.url)) window.open(item.url, "_blank", "noopener,noreferrer");
  }

  const b = overlay?.box || selection;
  const ends = overlay?.ends || (!overlay && single?.kind === "arrow" && endpoints(single, index));
  const unit = 1 / view.zoom;
  const more = menu === "more";
  const below = b && (b.y + b.height - view.y) * view.zoom + cy + 12;
  const above = b && (b.y - view.y) * view.zoom + cy - 52;
  const stripTop = below + 96 <= size.h ? below : above;
  return <div className="sketchpad wb" tabIndex={0} ref={root} onKeyDown={keyDown}
    onKeyUp={e => { if (e.key === " ") space.current = false; }}
    onBlur={() => { space.current = false; }}
    onCopy={e => copy(e, false)} onCut={e => copy(e, true)} onPaste={paste}>
    <div className="wb-header">
      <BoardPages p={p} patch={patch} board={board} />
      <Button title="Undo" disabled={!past.length} icon={Undo2} onClick={() => undo()} />
      <Button title="Redo" disabled={!redo.length} icon={Redo2} onClick={() => undo(true)} />
      <Button title="Fit to content" icon={Maximize} onClick={() => { pan(fit(area, size)); focus(); }} />
      <Button title="Actual size (100%)" onClick={() => { pan({ ...view, zoom: 1 }); focus(); }}>{Math.round(view.zoom * 100)}%</Button>
      <Button title="Whiteboard options" icon={Ellipsis} aria-expanded={more} onClick={() => toggle("more")} />
    </div>
    <div className="drawingview" ref={drawing}>
      <DotGrid x={size.w / 2 - view.x * view.zoom} y={(size.h - 46) / 2 - view.y * view.zoom} k={view.zoom} />
      <svg ref={svg} viewBox={viewport(view, size)} aria-label="Sketch area" className={tool === "select" ? "selecting" : ""}
        style={{ width: "100%", height: "100%", touchAction: "none", cursor: tool === "pan" ? "grab" : tool === "select" ? "default" : "crosshair" }}
        onPointerDown={begin} onPointerMove={move} onPointerUp={e => finish(e)}
        onPointerCancel={e => finish(e, true)} onLostPointerCapture={e => finish(e, true)}
        onDoubleClick={doubleClick}>
        <g data-artwork=""><BoardItems p={p} board={board} /></g>
        <g data-editor="" stroke="var(--accent)" fill="none" pointerEvents="none" strokeWidth={1.5 * unit}>
          {previews.map(r => !index.has(r.strokeId) && !p.deleted?.[`item:${board.id}:${r.strokeId}`] &&
            <polyline key={r.peerId} data-preview="" points={r.points} stroke={r.color} strokeWidth={5}
              strokeLinecap="round" strokeLinejoin="round" />)}
          {overlay?.points && <polyline points={overlay.points} stroke={color} strokeWidth={tool === "arrow" ? 3 : 5}
            strokeLinecap="round" strokeLinejoin="round" />}
          {overlay?.shape && <g stroke="none"><BoardItems p={p} board={{ items: [{ ...overlay.shape, id: "preview" }] }} /></g>}
          {overlay?.region && <rect {...overlay.region} fill="var(--accent)" fillOpacity=".12" />}
          {overlay?.target && <rect {...overlay.target} rx={6} strokeWidth={3 * unit} />}
          {overlay?.guides?.map(({ key, value, b: other }) => {
            const span = union([b, other]);
            return key === "x" ? <line key={key} x1={value} x2={value} y1={span.y} y2={span.y + span.height} /> :
              <line key={key} y1={value} y2={value} x1={span.x} x2={span.x + span.width} />;
          })}
          {b && !label && !ends && <>
            <rect x={b.x - 4 * unit} y={b.y - 4 * unit} width={b.width + 8 * unit} height={b.height + 8 * unit} />
            <circle data-resize="" cx={b.x + b.width + 4 * unit} cy={b.y + b.height + 4 * unit}
              r={6 * unit} pointerEvents="all" fill="var(--panel)" style={{ cursor: "nwse-resize" }} />
          </>}
          {ends && ends.map((point, i) => <circle key={i} data-endpoint={i ? "end" : "start"} cx={point.x} cy={point.y}
            r={6 * unit} pointerEvents="all" fill="var(--panel)" style={{ cursor: "crosshair" }} />)}
        </g>
      </svg>
      {b && !label && !menu && selected.length > 0 && (
        <div className="wb-dock wb-transform" role="toolbar" aria-label="Transform selection"
          style={{ left: clamp((center(b).x - view.x) * view.zoom + cx, 62, size.w - 62),
            top: clamp(stripTop, 5, size.h - 96) }}>
          {[[Move, "Move"], [RotateCw, "Rotate"], [Maximize2, "Scale"]].map(([Icon, name]) =>
            <button key={name} type="button" aria-label={name} title={name}
              onPointerDown={e => startTransform(e, name)}><Icon /></button>)}
        </div>
      )}
      {!items.length && !label && !overlay && !menu && <span>Double-click to type or drop an image</span>}
      {label ? <TextEditor item={label} view={view} size={size} submit={submit} cancel={reset} /> :
        <Dock p={p} tool={tool} choose={choose} selected={selected} clear={reset} menu={menu} toggle={toggle}
          edit={edit} editable={editable} erase={() => erase()} group={group} layer={layer} duplicate={duplicate}
          color={color} paint={c => {
            ink(c); show("");
            if (selected.length) update(a => a.color ? { ...a, color: c } : a);
            focus();
          }} upload={() => file.current.click()} convert={convert} insert={insertTemplate}
          addTask={t => insert([{ id: uid(), kind: "task", taskId: t.id, x: view.x - 140, y: view.y - 34, width: 280, height: 68 }])} />}
      {more && <div className="wb-pop wb-more">
        <Button title="Zoom out" icon={ZoomOut} onClick={() => pan(zoomAt(view, .8))} />
        <Button title="Actual size" onClick={() => pan({ ...view, zoom: 1 })}>{Math.round(view.zoom * 100)}%</Button>
        <Button title="Zoom in" icon={ZoomIn} onClick={() => pan(zoomAt(view, 1.25))} />
        <Button title="Download whiteboard" icon={Download} onClick={async () => {
          show("");
          try { await exportSketch(svg.current, p.name); }
          catch { say("Couldn’t export this drawing"); }
        }} />
      </div>}
      <input hidden type="file" multiple ref={file} accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
        onChange={e => { if (e.target.files.length) upload(e.target.files); e.target.value = ""; }} />
    </div>
  </div>;
}
