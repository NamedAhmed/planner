import { useCursorSpace, CursorLayer } from "../sync/live.jsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Eye, Flag, LayoutGrid, LockKeyhole, Maximize, Plus, X } from "lucide-react";
import { PRIORITIES, sectionOf, sectionsOf, taskFraction, toggleTask, uid } from "../model.js";
import { arrange, edgePath, fitView, grid, layout, nodeHeight, nodeWidth, nodesIn, placeNodes, prerequisites,
  snapLight, wouldCycle } from "./diagramModel.js";
import { wheelHandler, zoomScreen } from "./viewport.js";
import DotGrid from "./DotGrid.jsx";
import Avatar from "../Avatar.jsx";
import { AssetImage, openAsset } from "./assets.jsx";
import { startDrag } from "./drop.js";
import { openTask } from "./DocPanel.jsx";

const rect = (a) => ({ x: a.x, y: a.y, w: nodeWidth, h: nodeHeight });
const SIDES = ["top", "right", "bottom", "left"];
const ease = (t) => 1 - (1 - t) ** 3;
const mix = (a, b, t) => a + (b - a) * t;
const onGrid = (n) => Math.round(n / grid) * grid;
const stillMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function DiagramPanel({ p, patch, say }) {
  const viewport = useRef(), drag = useRef(), focus = useRef(), pinch = useRef(), anim = useRef();
  const drafting = useRef(false), touches = useRef(new Map()), space = useRef(false), live = useRef();
  const [ghost, moveGhost] = useState(null);
  const [link, setLink] = useState(null);
  const [picked, pick] = useState("");
  const [sel, setSel] = useState([]);
  const [box, setBox] = useState(null);
  const [tween, setTween] = useState(null);
  const [draft, setDraft] = useState(null);
  const [edge, setEdge] = useState("");
  const [view, setView] = useState(null);
  const [size, resize] = useState({ w: 0, h: 0 });
  const parts = sectionsOf(p);
  const assets = p.diagramAssets || [];
  const hidden = p.diagramHidden || [];
  const g = useMemo(() => layout(p.tasks, p.nodePositions, sectionsOf(p), p.diagramAssets, p.diagramHidden),
    [p.tasks, p.sections, p.nodePositions, p.diagramAssets, p.diagramHidden]);
  const auto = useMemo(() => fitView(g.points, size, 0.5, 1, 36), [g, size]);
  const v = view || (size.w ? auto : { x: 0, y: 0, k: 1 });
  useCursorSpace("diagram", viewport, (e, rect) => ({
    x: (e.clientX - rect.left - v.x) / v.k,
    y: (e.clientY - rect.top - v.y) / v.k,
  }));
  const offCount = hidden.filter((id) => p.tasks.some((t) => t.id === id)).length;
  live.current = { v, g, size, p, patch };
  const world = (e) => {
    const r = viewport.current.getBoundingClientRect(), { v } = live.current;
    return { x: (e.clientX - r.left - v.x) / v.k, y: (e.clientY - r.top - v.y) / v.k };
  };
  const source = (id) => g.points.find((a) => a.task.id === id);
  const clear = () => { pick(""); setEdge(""); setSel([]); };

  useLayoutEffect(() => {
    const el = viewport.current;
    const observer = new ResizeObserver(() => resize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    // Any plain wheel zooms toward the pointer; shift+wheel pans sideways. One update per frame.
    const wheel = wheelHandler(({ factor, dx, clientX, clientY }) => {
      if (drag.current?.moved && drag.current.mode !== "pan") return;
      const r = el.getBoundingClientRect();
      setView((old) => {
        let cur = old || live.current.v;
        if (dx) cur = { ...cur, x: cur.x - dx };
        return factor === 1 ? cur : zoomScreen(cur, factor, clientX - r.left, clientY - r.top);
      });
    });
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); el.removeEventListener("wheel", wheel); cancelAnimationFrame(anim.current); };
  }, []);
  useEffect(() => {
    // Opening a hidden task in the diagram puts it back.
    if (p.diagramFocus && hidden.includes(p.diagramFocus)) patch({ diagramHidden: hidden.filter((id) => id !== p.diagramFocus) });
  }, [p.diagramFocus]);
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
      nodePositions: placeNodes(g.points, p.nodePositions, { [task.id]: at }) });
  }
  const startDraft = (at) => {
    drafting.current = true; clear();
    setDraft({ x: onGrid(at.x), y: onGrid(at.y), from: at.from });
  };
  const centre = () => ({ x: (size.w / 2 - v.x) / v.k - nodeWidth / 2, y: (size.h / 2 - v.y) / v.k - nodeHeight / 2 });

  function begin(e) {
    if (e.target.closest("[data-ui], .edge")) return;
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) {
        const [a, b] = touches.current.values();
        drag.current = null; moveGhost(null); setLink(null); setBox(null);
        pinch.current = { dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: v };
        return;
      }
    }
    if (!(e.button === 0 || e.button === 1) || drag.current || pinch.current) return;
    if (e.button === 1) e.preventDefault();
    const el = e.target.closest("[data-node]");
    const handle = e.target.closest("[data-handle]");
    const point = el && source(el.dataset.node);
    const mode = e.button === 1 || space.current ? "pan" : !point ? (e.pointerType === "touch" ? "pan" : "box")
      : handle ? "connect" : "move";
    if (!el) viewport.current.focus({ preventScroll: true });
    const d = { mode, point, id: e.pointerId, x: e.clientX, y: e.clientY, view: v, base: e.shiftKey ? sel : [] };
    if (mode === "move") {
      const id = point.task.id;
      d.group = (sel.includes(id) ? sel : [id]).map(source).filter(Boolean);
    }
    drag.current = d;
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
    if (d.mode === "box") {
      const r = viewport.current.getBoundingClientRect();
      const s = { x: Math.min(d.x, e.clientX) - r.left, y: Math.min(d.y, e.clientY) - r.top, w: Math.abs(dx), h: Math.abs(dy) };
      setBox(s);
      const hits = nodesIn(g.points, { x: (s.x - v.x) / v.k, y: (s.y - v.y) / v.k, w: s.w / v.k, h: s.h / v.k });
      return setSel([...new Set([...d.base, ...hits])]);
    }
    if (d.mode === "connect") {
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-node]");
      const target = hit && !hit.dataset.asset && hit.dataset.node !== d.point.task.id && viewport.current.contains(hit)
        ? hit.dataset.node : "";
      return setLink({ id: d.point.task.id, ...world(e), target });
    }
    // Move: the grabbed node snaps lightly to the dot grid; the rest of the selection follows.
    const k = d.view.k, lead = d.point;
    const ox = snapLight(lead.x + dx / k, 6 / k) - lead.x, oy = snapLight(lead.y + dy / k, 6 / k) - lead.y;
    d.pos = Object.fromEntries(d.group.map((a) => [a.task.id, { x: a.x + ox, y: a.y + oy }]));
    moveGhost(d.pos);
  }
  function finish(e, cancel = false) {
    touches.current.delete(e.pointerId);
    if (pinch.current) { if (touches.current.size < 2) pinch.current = null; return; }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    moveGhost(null); setLink(null); setBox(null);
    if (cancel) return;
    if (d.mode === "pan" || d.mode === "box") { if (!d.moved && !d.base.length) clear(); return; }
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
      patch({ nodePositions: placeNodes(g.points, p.nodePositions, d.pos) });
    } else {
      // Dropped on a plan part: the task moves there.
      const part = hit?.closest("[data-section]")?.dataset.section;
      if (part && !d.point.asset && d.group.length === 1) patch({ tasks: p.tasks.map((t) => t.id === id ? { ...t, tag: part } : t) });
    }
  }
  function activate(id, e) {
    if (picked && picked !== id) return connect(picked, id);
    if (picked) return pick("");
    setEdge("");
    if (e?.shiftKey) return setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
    setSel([id]);
    openTask(id);
  }
  function setStatus(t) {
    patch({ tasks: p.tasks.map((a) => a.id === t.id ? toggleTask(a) : a) });
  }
  function removeSelection() {
    if (edge) return cut();
    if (!sel.length) return;
    const ids = new Set(sel);
    const off = sel.filter((id) => p.tasks.some((t) => t.id === id));
    setView(v); setSel([]);
    patch({ diagramHidden: [...new Set([...hidden, ...off])], diagramAssets: assets.filter((a) => !ids.has(a.id)),
      ...(ids.has(p.diagramFocus) && { diagramFocus: "" }) });
    if (off.length) say(off.length === 1 ? "Removed from the diagram. The task is still in the plan" : "Removed from the diagram. The tasks are still in the plan");
  }
  function nudge(dx, dy) {
    setView(v);
    patch({ nodePositions: placeNodes(g.points, p.nodePositions, Object.fromEntries(sel.map(source).filter(Boolean)
      .map((a) => [a.task.id, { x: a.x + dx, y: a.y + dy }]))) });
  }
  function arrangeAll() {
    const positions = arrange(p.tasks, sectionsOf(p), p.diagramAssets, hidden);
    const target = fitView(Object.values(positions), size, 0.5, 1, 36);
    patch({ nodePositions: positions, diagramFocus: "" });
    cancelAnimationFrame(anim.current);
    if (stillMotion()) { setTween(null); return setView(null); }
    const from = new Map(g.points.map((a) => [a.task.id, { x: at(a).x, y: at(a).y }]));
    const start = v, t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / 420), k = ease(t);
      if (t < 1) {
        setTween({ from, t: k });
        setView({ k: mix(start.k, target.k, k), x: mix(start.x, target.x, k), y: mix(start.y, target.y, k) });
        anim.current = requestAnimationFrame(tick);
      } else { setTween(null); setView(null); }
    };
    setTween({ from, t: 0 });
    anim.current = requestAnimationFrame(tick);
  }
  function at(a) {
    const id = a.task.id;
    if (ghost?.[id]) return ghost[id];
    const old = tween?.from.get(id);
    return old ? { x: mix(old.x, a.x, tween.t), y: mix(old.y, a.y, tween.t) } : a;
  }
  const selected = g.edges.find(([a, b]) => a.task.id + ">" + b.task.id === edge);
  const cut = () => selected && connect(selected[0].task.id, selected[1].task.id, true);
  const named = (a, b) => a.task.title + " blocks " + b.task.title;
  const linkSource = link && source(link.id);
  const linkTarget = link?.target && source(link.target);

  function keyDown(e) {
    if (e.target.closest("input, textarea")) return;
    const k = e.key;
    if (k === "Escape") { clear(); drafting.current = false; setDraft(null); return; }
    if (k === " " && e.target === viewport.current) { e.preventDefault(); space.current = true; return; }
    if ((k === "a" || k === "A") && (e.ctrlKey || e.metaKey)) { setSel(g.points.map((a) => a.task.id)); setEdge(""); }
    else if ((k === "Delete" || k === "Backspace") && (edge || sel.length)) removeSelection();
    else if (k.startsWith("Arrow") && sel.length) {
      const step = e.shiftKey ? grid : 4;
      nudge(k === "ArrowLeft" ? -step : k === "ArrowRight" ? step : 0, k === "ArrowUp" ? -step : k === "ArrowDown" ? step : 0);
    } else return;
    e.preventDefault();
  }

  return (
    <div className="diagram" onKeyDown={keyDown} onKeyUp={(e) => { if (e.key === " ") space.current = false; }}>
      <div className="flowtools">
        {picked && <span>Choose the task it blocks</span>}
        {offCount > 0 && <button title={"Show " + offCount + " removed " + (offCount === 1 ? "task" : "tasks")}
          onClick={() => patch({ diagramHidden: [] })}><Eye />{offCount}</button>}
        {!!g.points.length && <>
          <button title="Arrange by part" aria-label="Arrange by part" onClick={arrangeAll}><LayoutGrid /></button>
          <button title="Fit diagram" aria-label="Fit diagram" onClick={() => setView(null)}><Maximize /></button>
          <button title="Actual size" className="zoomread"
            onClick={() => setView({ ...v, k: 1, x: size.w / 2 - (size.w / 2 - v.x) / v.k, y: size.h / 2 - (size.h / 2 - v.y) / v.k })}>
            {Math.round(v.k * 100)}%</button>
        </>}
        <button className="addflow" title="New task" aria-label="New task" onClick={() => startDraft(centre())}><Plus />Task</button>
      </div>
      <div ref={viewport} className={"graphscroll" + (link ? " linking" : "")} tabIndex={-1}
        onPointerDown={begin} onPointerMove={move} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)}
        onLostPointerCapture={(e) => finish(e, true)}
        onDoubleClick={(e) => {
          if (e.target.closest("[data-node], [data-ui], .edge")) return;
          const w = world(e);
          startDraft({ x: w.x - nodeWidth / 2, y: w.y - nodeHeight / 2 });
        }}>
        <CursorLayer space="diagram" place={(x, y) => ({ x: x * v.k + v.x, y: y * v.k + v.y })} />
        <DotGrid x={v.x} y={v.y} k={v.k} />
        <div className="canvas" data-k={v.k} style={{ "--k": v.k, transform: `translate(${v.x}px,${v.y}px) scale(${v.k})` }}>
          <svg width="1" height="1">
            {g.edges.map(([a, b]) => {
              const key = a.task.id + ">" + b.task.id;
              const { d, head } = edgePath(rect(at(a)), rect(at(b)));
              const choose = () => { setEdge(key); setSel([]); };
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
              const { d, head } = edgePath(rect(at(linkSource)), linkTarget ? rect(at(linkTarget)) : { x: link.x, y: link.y, w: 0, h: 0 });
              return <g className="edge draft" data-target={linkTarget ? "on" : "off"}>
                <path d={d} stroke="var(--accent)" strokeWidth="1.8" strokeDasharray={linkTarget ? undefined : "5 4"} />
                <path d={head} stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </g>;
            })()}
          </svg>
          {selected && (() => {
            const { mid } = edgePath(rect(at(selected[0])), rect(at(selected[1])));
            return <button data-ui className="edgecut" title="Remove link" aria-label={"Remove link: " + named(...selected)}
              style={{ left: mid.x, top: mid.y }} onClick={cut}><X /></button>;
          })()}
          {g.points.map((point) => {
            const { task: t, asset, blockers } = point;
            const id = t.id;
            const state = t.status === 2 ? "Done" : blockers.length ? "Blocked" : "Ready";
            const hint = state === "Blocked" ? "Blocked by " + blockers.map((a) => a.title).join(", ") : state;
            const member = !asset && t.assignee && p.members?.find((m) => m.id === t.assignee);
            const steps = !asset && t.steps?.length ? t.steps : null;
            const done = steps ? taskFraction(t) : 0;
            const pos = at(point);
            return (
              <div key={id} className={"node" + (sel.includes(id) ? " sel" : "") + (picked === id ? " on" : "")
                + (ghost?.[id] ? " lifted" : "") + (link?.target === id ? " target" : "")}
                data-node={id} data-asset={asset || undefined} data-state={asset ? undefined : state}
                style={{ left: pos.x, top: pos.y, width: nodeWidth, height: nodeHeight }}>
                {asset ? <>
                  <button className="assetnode" title={t.name} draggable
                    onDragStart={(e) => startDrag(e, t)} onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => { if (e.shiftKey) return activate(id, e); setSel([id]); openAsset(p.id, t, say); }}>
                    {t.kind === "image" ? <AssetImage project={p.id} asset={t} /> : t.name}
                  </button>
                  <button className="noderemove quiet" title="Remove node" onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => patch({ diagramAssets: assets.filter((a) => a !== t) })}><X /></button>
                </> : <>
                  <button className="nodetitle" title={t.title + " · " + hint} onClick={(e) => activate(id, e)}>
                    <span className="nodename">{t.title}</span>
                    {state === "Blocked" && <LockKeyhole aria-label={hint} />}
                  </button>
                  <button data-ui className="nodecheck" onClick={() => setStatus(t)}
                    aria-label={["Start ", "Complete ", "Reopen "][t.status || 0] + t.title}
                    title={["Not started", "In progress", "Done"][t.status || 0]}>
                    <i className="taskdot" data-status={t.status || 0} />
                  </button>
                  <span className="nodemeta" aria-hidden="true">
                    <span className="partpill">{sectionOf(t) || "No part"}</span>
                    {t.priority > 0 && <Flag className="nodeflag" data-level={t.priority} aria-label={PRIORITIES[t.priority] + " priority"} />}
                    {member && <Avatar member={member} size={18} />}
                  </span>
                  {steps && <span className="nodebar" title={steps.filter((s) => s.done).length + " of " + steps.length + " steps"}
                    data-progress={Math.round(done * 100)}>
                    <i className="done" style={{ width: done * 100 + "%" }} />
                    {t.status === 1 && <i className="doing" style={{ width: (1 - done) * 100 + "%" }} />}
                  </span>}
                </>}
                {!asset && SIDES.map((side) => (
                  <button key={side} className="nodehandle" data-handle data-side={side}
                    title={"Drag to a task that " + t.title + " blocks, or to empty space for a new one"}
                    aria-label={t.title + " blocks"} tabIndex={side === "right" ? 0 : -1}
                    onClick={() => pick(picked === id ? "" : id)} />
                ))}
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
        {box && <div className="marquee" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
        {!g.points.length && !draft && <button className="emptyflow" onClick={() => startDraft(centre())}>Double-click to add a task</button>}
      </div>
    </div>
  );
}
