import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, LockKeyhole, Maximize, Minus, Plus, X } from "lucide-react";
import { sectionsOf, uid } from "../model.js";
import { layout, nodeHeight, nodeWidth, prerequisites, wouldCycle } from "./diagramModel.js";
import { AssetImage, openAsset } from "./assets.jsx";
import { startDrag } from "./drop.js";
import { openTask, TaskLabel } from "./DocPanel.jsx";

function path(a, b) {
  const x = a.x + nodeWidth, y = a.y + nodeHeight / 2;
  const end = b.x - 4, bottom = b.y + nodeHeight / 2;
  // Longer edges travel in the gap between rows, clear of intermediate nodes.
  if (end - x > nodeWidth) {
    const gap = y + (bottom < y ? -28 : 28);
    return `M${x} ${y} Q${x + 22} ${y} ${x + 22} ${gap} H${end - 22} V${bottom} H${end}`;
  }
  const bend = Math.max(28, Math.abs(end - x) / 2);
  return `M${x} ${y} C${x + bend} ${y} ${end - bend} ${bottom} ${end} ${bottom}`;
}

function fit(el, g, min = 0) {
  const k = Math.max(min, Math.min(1, el.clientWidth / g.width, el.clientHeight / g.height));
  return { k, x: Math.max(0, (el.clientWidth - g.width * k) / 2), y: 0 };
}

function zoom(v, factor, x, y) {
  const k = Math.min(2.5, Math.max(0.1, v.k * factor));
  return { k, x: x - (x - v.x) * k / v.k, y: y - (y - v.y) * k / v.k };
}

export default function DiagramPanel({ p, patch, say }) {
  const viewport = useRef(), drag = useRef(), focus = useRef();
  const [line, draw] = useState(null);
  const [picked, pick] = useState("");
  const [creating, create] = useState("");
  const [view, setView] = useState(null);
  const [size, resize] = useState(0);
  const parts = sectionsOf(p);
  const assets = p.diagramAssets || [];
  const g = useMemo(() => layout(p.tasks, p.nodePositions, sectionsOf(p), p.diagramAssets),
    [p.tasks, p.sections, p.nodePositions, p.diagramAssets]);
  const source = g.points.find((a) => a.task.id === picked);
  const v = view || (size ? fit(viewport.current, g, 0.8) : { x: 0, y: 0, k: 1 });
  const reset = () => setView(fit(viewport.current, g));
  const scale = (factor) => setView(zoom(v, factor, viewport.current.clientWidth / 2, viewport.current.clientHeight / 2));

  useLayoutEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => resize((n) => n + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = viewport.current;
    function wheel(e) {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView((old) => {
        const current = old || fit(el, g, 0.8);
        if (e.ctrlKey || e.metaKey) return zoom(current, Math.exp(-e.deltaY / 260), e.clientX - r.left, e.clientY - r.top);
        return { ...current, x: current.x - e.deltaX, y: current.y - e.deltaY };
      });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [g]);
  useLayoutEffect(() => {
    const node = g.points.find((a) => a.task.id === p.diagramFocus);
    if (!node || focus.current === node.task.id) return;
    focus.current = node.task.id;
    const el = viewport.current;
    setView({ k: 1, x: (el.clientWidth - nodeWidth) / 2 - node.x, y: (el.clientHeight - nodeHeight) / 2 - node.y });
  }, [p.diagramFocus, g]);

  function connect(from, to, remove = false) {
    pick("");
    if (!remove && wouldCycle(p.tasks, from, to)) return say("That would create a dependency loop");
    patch({ tasks: p.tasks.map((t) => {
      if (t.id !== to) return t;
      const ids = prerequisites(t).filter((id) => id !== from && p.tasks.some((a) => a.id === id));
      if (!remove) ids.push(from);
      const [after = "", ...alsoAfter] = ids;
      return { ...t, after, alsoAfter };
    }) });
  }
  function addTask(e) {
    e.preventDefault();
    const title = e.currentTarget.elements.task.value.trim();
    if (!title) return;
    const tag = e.currentTarget.elements.part.value;
    const task = { id: uid(), title, tag, status: 0, description: "", assignee: "", steps: [], links: [] };
    patch({ tasks: [...p.tasks, task], sections: parts.length ? parts : [tag], diagramFocus: task.id });
    create("");
  }
  function begin(e, point, connecting = false) {
    if (e.button !== 0 || drag.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { point, connecting, x: e.clientX, y: e.clientY, id: e.pointerId, view: v };
    if (connecting) pick(point.task.id);
    else if (!point) pick("");
  }
  function move(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    if (!d.point) return setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
    if (d.connecting) {
      const r = viewport.current.getBoundingClientRect();
      draw({ x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k - nodeHeight / 2 });
    } else {
      d.pos = { x: Math.max(0, d.point.x + dx / v.k), y: Math.max(0, d.point.y + dy / v.k) };
      draw({ ...d.pos, id: d.point.task.id });
    }
  }
  function finish(e, cancel = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    draw(null);
    if (cancel) return pick("");
    if (!d.point) return;
    const id = d.point.task.id;
    if (d.connecting) {
      if (!d.moved) return;
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-node]");
      if (el && viewport.current.contains(el) && !el.dataset.asset && el.dataset.node !== id) connect(id, el.dataset.node);
      pick("");
    } else if (d.pos) {
      setView(v);
      patch({ nodePositions: { ...p.nodePositions, [id]: d.pos } });
    } else if (!d.point.asset) activate(id);
  }
  function activate(id) {
    if (picked && picked !== id) connect(picked, id);
    else if (picked) pick("");
    else openTask(id);
  }
  const at = (a) => line?.id === a.task.id ? line : a;
  const start = (part = parts[0] || "General") => { pick(""); create(part); };

  return (
    <div className="diagram" onKeyDown={(e) => {
      if (e.key === "Escape") { pick(""); create(""); }
    }}>
      {creating ? (
        <form className="inlineform flowtools" onSubmit={addTask}>
          <input autoFocus required name="task" aria-label="Task title" placeholder="Task title" />
          <select name="part" aria-label="Task part" defaultValue={creating}>
            {(parts.length ? parts : ["General"]).map((s) => <option key={s}>{s}</option>)}
          </select>
          <button title="Create task"><Plus /></button>
          <button type="button" title="Cancel" onClick={() => create("")}><X /></button>
        </form>
      ) : (
        <div className="flowtools">
          {picked && <span>Choose the task it blocks</span>}
          <div className="spacer" />
          {Object.keys(p.nodePositions || {}).length > 0 &&
            <button title="Auto layout" onClick={() => { patch({ nodePositions: {}, diagramFocus: "" }); setView(null); }}><LayoutGrid /></button>}
          {!!g.points.length && <>
            <button title="Zoom out" onClick={() => scale(0.8)}><Minus /></button>
            <button title="Fit diagram" onClick={reset}><Maximize /></button>
            <button title="Zoom in" onClick={() => scale(1.25)}><Plus /></button>
          </>}
          <button className="addflow" title="New task" onClick={() => start()}><Plus />Task</button>
        </div>
      )}
      <div ref={viewport} className="graphscroll"
        onPointerMove={move} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)}
        onPointerDown={(e) => { if (!e.target.closest("button, .edge")) begin(e); }}>
        <div className="canvas" style={{ width: g.width, height: g.height, transform: `translate(${v.x}px,${v.y}px) scale(${v.k})` }}>
          {g.lanes.map(({ name, top, asset }) => (
            <div key={asset ? "asset" : "lane-" + name} className="flowlane" style={{ top }}>
              {asset ? name : <button title={"Add task to " + name} onClick={() => start(name)}><span>{name}</span><Plus /></button>}
            </div>
          ))}
          <svg width={g.width} height={g.height}>
            {g.edges.map(([a, b]) => {
              const d = path(at(a), at(b));
              const label = "Remove link: " + a.task.title + " blocks " + b.task.title;
              const remove = () => connect(a.task.id, b.task.id, true);
              return (
                <g key={JSON.stringify([a.task.id, b.task.id])} className="edge" data-cleared={a.task.status === 2}
                  role="button" aria-label={label} tabIndex={0} onClick={remove}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); remove(); } }}>
                  <title>{label}</title>
                  <path d={d} stroke="transparent" strokeWidth="16" />
                  <path d={d + " m-6 -4 l6 4 -6 4"} stroke="currentColor" strokeWidth="1.6" />
                </g>
              );
            })}
            {source && line && !line.id && <path d={path(source, line)} stroke="var(--accent)" strokeWidth="2" fill="none" />}
          </svg>
          {g.points.map((point) => {
            const { task: t, asset, blockers } = point;
            const state = t.status === 2 ? "Done" : blockers.length ? "Blocked" : "Ready";
            const hint = state === "Blocked" ? "Blocked by " + blockers.map((a) => a.title).join(", ") : state;
            return (
              <div key={t.id} className={"node" + (picked === t.id ? " on" : "")}
                data-node={t.id} data-asset={asset || undefined} data-state={asset ? undefined : state}
                style={{ left: at(point).x, top: at(point).y, width: nodeWidth, height: nodeHeight }}
                onPointerDown={(e) => begin(e, point)}>
                {asset ? <>
                  <button className="assetnode" title={t.name} draggable
                    onDragStart={(e) => startDrag(e, t)} onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => openAsset(p.id, t, say)}>
                    {t.kind === "image" ? <AssetImage project={p.id} asset={t} /> : t.name}
                  </button>
                  <button className="nodehandle quiet" title="Remove node" onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => patch({ diagramAssets: assets.filter((a) => a !== t) })}><X /></button>
                </> : <>
                  <button className="nodetitle" title={t.title + " · " + hint}
                    onPointerDown={(e) => begin(e, point)}
                    onClick={(e) => { if (e.detail === 0) activate(t.id); }}>
                    <TaskLabel task={t} members={p.members} />
                    {state === "Blocked" && <LockKeyhole aria-label={hint} />}
                  </button>
                  <button className="nodehandle" title={"Drag to a task that " + t.title + " blocks"} aria-label={t.title + " blocks"}
                    onPointerDown={(e) => begin(e, point, true)}
                    onClick={(e) => { if (e.detail === 0) pick(t.id); }} />
                </>}
              </div>
            );
          })}
        </div>
        {!g.lanes.length && !creating && <button className="emptyflow" onClick={() => start()}>Create your first task</button>}
      </div>
    </div>
  );
}
