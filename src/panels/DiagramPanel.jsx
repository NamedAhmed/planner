import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, LockKeyhole, Maximize, Plus, X } from "lucide-react";
import { sectionOf, sectionsOf, uid } from "../model.js";
import { arrange, edgePath, fitView, layout, movedPositions, nodeHeight, nodeWidth, prerequisites, wouldCycle } from "./diagramModel.js";
import { wheelFactor, wheelIntent, zoomScreen } from "./viewport.js";
import { AssetImage, openAsset } from "./assets.jsx";
import { startDrag } from "./drop.js";
import { openTask, TaskLabel } from "./DocPanel.jsx";

const rect = (a) => ({ x: a.x, y: a.y, w: nodeWidth, h: nodeHeight });

export default function DiagramPanel({ p, patch, say }) {
  const viewport = useRef(), drag = useRef(), focus = useRef(), pinch = useRef();
  const drafting = useRef(false), touches = useRef(new Map()), space = useRef(false), live = useRef();
  const [ghost, moveGhost] = useState(null);
  const [link, setLink] = useState(null);
  const [picked, pick] = useState("");
  const [draft, setDraft] = useState(null);
  const [edge, setEdge] = useState("");
  const [view, setView] = useState(null);
  const [size, resize] = useState({ w: 0, h: 0 });
  const parts = sectionsOf(p);
  const assets = p.diagramAssets || [];
  const g = useMemo(() => layout(p.tasks, p.nodePositions, sectionsOf(p), p.diagramAssets),
    [p.tasks, p.sections, p.nodePositions, p.diagramAssets]);
  const auto = useMemo(() => fitView(g.points, size, 0.6, 1), [g, size]);
  const v = view || (size.w ? auto : { x: 0, y: 0, k: 1 });
  live.current = { v, g, size, p, patch };
  const world = (e) => {
    const r = viewport.current.getBoundingClientRect(), { v } = live.current;
    return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k };
  };
  const source = (id) => g.points.find((a) => a.task.id === id);

  useLayoutEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => resize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    function wheel(e) {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView((old) => {
        const cur = old || live.current.v;
        if (wheelIntent(e) === "zoom") return zoomScreen(cur, wheelFactor(e), e.clientX - r.left, e.clientY - r.top);
        const m = e.deltaMode === 1 ? 33 : 1;
        return { ...cur, x: cur.x - (e.shiftKey ? e.deltaY : e.deltaX) * m, y: cur.y - (e.shiftKey ? 0 : e.deltaY) * m };
      });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); el.removeEventListener("wheel", wheel); };
  }, []);
  useLayoutEffect(() => {
    const node = g.points.find((a) => a.task.id === p.diagramFocus);
    if (!node || focus.current === node.task.id) return;
    focus.current = node.task.id;
    const el = viewport.current;
    setView({ k: 1, x: (el.clientWidth - nodeWidth) / 2 - node.x, y: (el.clientHeight - nodeHeight) / 2 - node.y });
  }, [p.diagramFocus, g]);

  function connect(from, to, remove = false) {
    pick(""); setEdge("");
    if (!remove && wouldCycle(p.tasks, from, to)) return say("That would create a dependency loop");
    patch({ tasks: p.tasks.map((t) => {
      if (t.id !== to) return t;
      const ids = prerequisites(t).filter((id) => id !== from && p.tasks.some((a) => a.id === id));
      if (!remove) ids.push(from);
      const [after = "", ...alsoAfter] = ids;
      return { ...t, after, alsoAfter };
    }) });
  }
  function addTask(title, at) {
    if (!drafting.current) return;
    drafting.current = false;
    title = title.trim();
    setDraft(null);
    if (!title) return;
    const from = source(at.from)?.task;
    const tag = from ? sectionOf(from) : parts[0] || "General";
    const task = { id: uid(), title, tag, status: 0, description: "", assignee: "", steps: [], links: [],
      ...(from ? { after: from.id, alsoAfter: [] } : {}) };
    setView(v);
    patch({ tasks: [...p.tasks, task], sections: parts.length ? parts : [tag], diagramFocus: task.id,
      nodePositions: movedPositions(g.points, p.nodePositions, task.id, at) });
  }
  const startDraft = (at) => { drafting.current = true; pick(""); setEdge(""); setDraft({ x: Math.round(at.x), y: Math.round(at.y), from: at.from }); };
  const centre = () => ({ x: (size.w / 2 - v.x) / v.k - nodeWidth / 2, y: (size.h / 2 - v.y) / v.k - nodeHeight / 2 });

  function begin(e) {
    if (e.target.closest("[data-ui], .edge")) return;
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) {
        const [a, b] = touches.current.values();
        drag.current = null; moveGhost(null); setLink(null);
        pinch.current = { dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: v };
        return;
      }
    }
    if (!(e.button === 0 || e.button === 1) || drag.current || pinch.current) return;
    const el = e.target.closest("[data-node]");
    const handle = e.target.closest("[data-handle]");
    const point = el && source(el.dataset.node);
    const mode = e.button === 1 || space.current || !point ? "pan" : handle ? "connect" : "move";
    if (mode === "pan" && !el) viewport.current.focus({ preventScroll: true });
    drag.current = { mode, point, id: e.pointerId, x: e.clientX, y: e.clientY, view: v };
  }
  function move(e) {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const z = pinch.current;
    if (z) {
      const [a, b] = touches.current.values();
      if (!b) return;
      const r = viewport.current.getBoundingClientRect();
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const next = zoomScreen(z.view, Math.hypot(b.x - a.x, b.y - a.y) / z.dist, z.mid.x - r.left, z.mid.y - r.top);
      return setView({ ...next, x: next.x + mid.x - z.mid.x, y: next.y + mid.y - z.mid.y });
    }
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      try { viewport.current.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    }
    if (d.mode === "pan") return setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
    if (d.mode === "connect") return setLink({ id: d.point.task.id, ...world(e) });
    d.pos = { x: d.point.x + dx / d.view.k, y: d.point.y + dy / d.view.k };
    moveGhost({ ...d.pos, id: d.point.task.id });
  }
  function finish(e, cancel = false) {
    touches.current.delete(e.pointerId);
    if (pinch.current) { if (touches.current.size < 2) pinch.current = null; return; }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    moveGhost(null); setLink(null);
    if (cancel) return;
    if (d.mode === "pan") { if (!d.moved) { pick(""); setEdge(""); } return; }
    const id = d.point.task.id;
    if (d.mode === "connect") {
      if (!d.moved) return;
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const el = hit?.closest("[data-node]");
      if (el && viewport.current.contains(el)) {
        if (!el.dataset.asset && el.dataset.node !== id) connect(id, el.dataset.node);
        else pick("");
      } else if (viewport.current.contains(hit)) {
        const at = world(e);
        startDraft({ x: at.x - nodeWidth / 2, y: at.y - nodeHeight / 2, from: id });
      }
      return;
    }
    if (!d.moved) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    if (viewport.current.contains(hit)) {
      setView(d.view);
      patch({ nodePositions: movedPositions(g.points, p.nodePositions, id, d.pos) });
    } else {
      // Dropped on a plan part: the task moves there.
      const part = hit?.closest("[data-section]")?.dataset.section;
      if (part && !d.point.asset) patch({ tasks: p.tasks.map((t) => t.id === id ? { ...t, tag: part } : t) });
    }
  }
  function activate(id) {
    if (picked && picked !== id) connect(picked, id);
    else if (picked) pick("");
    else openTask(id);
  }
  function arrangeAll() {
    patch({ nodePositions: arrange(p.tasks, sectionsOf(p), p.diagramAssets), diagramFocus: "" });
    setView(null);
  }
  const at = (a) => ghost?.id === a.task.id ? ghost : a;
  const selected = g.edges.find(([a, b]) => a.task.id + ">" + b.task.id === edge);
  const cut = () => selected && connect(selected[0].task.id, selected[1].task.id, true);
  const named = (a, b) => a.task.title + " blocks " + b.task.title;
  const linkSource = link && source(link.id);

  return (
    <div className="diagram" onKeyDown={(e) => {
      if (e.key === "Escape") { pick(""); setEdge(""); drafting.current = false; setDraft(null); }
      else if ((e.key === "Delete" || e.key === "Backspace") && edge && !e.target.closest("input")) { e.preventDefault(); cut(); }
      else if (e.key === " " && e.target === viewport.current) { e.preventDefault(); space.current = true; }
    }} onKeyUp={(e) => { if (e.key === " ") space.current = false; }}>
      <div className="flowtools">
        {picked && <span>Choose the task it blocks</span>}
        {!!g.points.length && <>
          <button title="Arrange by part" onClick={arrangeAll}><LayoutGrid /></button>
          <button title="Fit diagram" onClick={() => setView(null)}><Maximize /></button>
          <button title="Actual size" className="zoomread"
            onClick={() => setView({ ...v, k: 1, x: size.w / 2 - (size.w / 2 - v.x) / v.k, y: size.h / 2 - (size.h / 2 - v.y) / v.k })}>
            {Math.round(v.k * 100)}%</button>
        </>}
        <button className="addflow" title="New task" onClick={() => startDraft(centre())}><Plus />Task</button>
      </div>
      <div ref={viewport} className="graphscroll" tabIndex={-1}
        onPointerDown={begin} onPointerMove={move} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)}
        onDoubleClick={(e) => {
          if (e.target.closest("[data-node], [data-ui], .edge")) return;
          const w = world(e);
          startDraft({ x: w.x - nodeWidth / 2, y: w.y - nodeHeight / 2 });
        }}>
        <div className="canvas" data-k={v.k} style={{ "--k": v.k, transform: `translate(${v.x}px,${v.y}px) scale(${v.k})` }}>
          <svg width="1" height="1">
            {g.edges.map(([a, b]) => {
              const key = a.task.id + ">" + b.task.id;
              const { d, head } = edgePath(rect(at(a)), rect(at(b)));
              const choose = () => setEdge(key);
              return (
                <g key={key} className="edge" data-cleared={a.task.status === 2} data-on={edge === key}
                  role="button" aria-label={"Select link: " + named(a, b)} tabIndex={0} onClick={choose}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); } }}>
                  <title>{named(a, b)}</title>
                  <path d={d} stroke="transparent" strokeWidth="16" />
                  <path d={d} stroke="currentColor" strokeWidth="1.6" />
                  <path d={head} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              );
            })}
            {linkSource && (() => {
              const { d, head } = edgePath(rect(at(linkSource)), { x: link.x, y: link.y, w: 0, h: 0 });
              return <g className="edge draft"><path d={d} stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 4" /><path d={head} stroke="var(--accent)" strokeWidth="2" /></g>;
            })()}
          </svg>
          {selected && (() => {
            const { mid } = edgePath(rect(at(selected[0])), rect(at(selected[1])));
            return <button data-ui className="edgecut" title="Remove link" aria-label={"Remove link: " + named(...selected)}
              style={{ left: mid.x, top: mid.y }} onClick={cut}><X /></button>;
          })()}
          {g.points.map((point) => {
            const { task: t, asset, blockers } = point;
            const state = t.status === 2 ? "Done" : blockers.length ? "Blocked" : "Ready";
            const hint = state === "Blocked" ? "Blocked by " + blockers.map((a) => a.title).join(", ") : state;
            return (
              <div key={t.id} className={"node" + (picked === t.id ? " on" : "") + (ghost?.id === t.id ? " lifted" : "")}
                data-node={t.id} data-asset={asset || undefined} data-state={asset ? undefined : state}
                style={{ left: at(point).x, top: at(point).y, width: nodeWidth, height: nodeHeight }}>
                {asset ? <>
                  <button className="assetnode" title={t.name} draggable
                    onDragStart={(e) => startDrag(e, t)} onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => openAsset(p.id, t, say)}>
                    {t.kind === "image" ? <AssetImage project={p.id} asset={t} /> : t.name}
                  </button>
                  <button className="nodehandle quiet" title="Remove node" onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => patch({ diagramAssets: assets.filter((a) => a !== t) })}><X /></button>
                </> : <>
                  <button className="nodetitle" title={t.title + " · " + hint} onClick={() => activate(t.id)}>
                    <TaskLabel task={t} members={p.members} />
                    {state === "Blocked" && <LockKeyhole aria-label={hint} />}
                  </button>
                  <button className="nodehandle" data-handle title={"Drag to a task that " + t.title + " blocks, or to empty space for a new one"}
                    aria-label={t.title + " blocks"} onClick={() => pick(picked === t.id ? "" : t.id)} />
                </>}
              </div>
            );
          })}
          {draft && (
            <form data-ui className="draft" style={{ left: draft.x, top: draft.y, width: nodeWidth, height: nodeHeight }}
              onSubmit={(e) => { e.preventDefault(); addTask(e.currentTarget.elements.task.value, draft); }}>
              <input autoFocus name="task" aria-label="Task title" placeholder="Task"
                onBlur={(e) => addTask(e.currentTarget.value, draft)} />
            </form>
          )}
        </div>
        {!g.points.length && !draft && <button className="emptyflow" onClick={() => startDraft(centre())}>Double-click to add a task</button>}
      </div>
    </div>
  );
}
