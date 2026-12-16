import React, { useEffect, useRef, useState } from "react";
import { LayoutGrid, X } from "lucide-react";
import { layout, wouldCycle } from "./diagramModel.js";
import { AssetImage, openAsset } from "./assets.jsx";
import { startDrag } from "./drop.js";

function path(a, b) {
  const x = a.x + 156, y = a.y + 18, end = b.x - 4, bottom = b.y + 18;
  const bend = Math.max(28, Math.abs(end - x) / 2);
  return "M" + x + " " + y + " C" + (x + bend) + " " + y + " " + (end - bend) + " " + bottom + " " + end + " " + bottom;
}

export default function DiagramPanel({ p, patch, say }) {
  const canvas = useRef();
  const drag = useRef();
  const [line, draw] = useState(null);
  const [picked, pick] = useState("");
  const assets = p.diagramAssets || [];
  const nodes = [...p.tasks, ...assets];
  const g = layout(nodes, p.nodePositions);
  const source = g.points.find((a) => a.task.id === picked);
  useEffect(() => {
    if (!p.diagramFocus) return;
    canvas.current?.querySelector('[data-node="' + CSS.escape(p.diagramFocus) + '"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [p.diagramFocus]);

  function setAfter(id, after) {
    pick("");
    if (after && wouldCycle(nodes, after, id)) return say("That would create a dependency loop");
    if (after && assets.some((a) => a.id === after || a.id === id)) return;
    patch({ tasks: p.tasks.map((t) => t.id === id ? { ...t, after } : t) });
  }
  function begin(e, point, connecting) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { point, connecting, x: e.clientX, y: e.clientY, id: e.pointerId };
    if (connecting) pick(point.task.id);
  }
  function move(e) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    if (d.connecting) {
      const r = canvas.current.getBoundingClientRect();
      draw({ x: e.clientX - r.left, y: e.clientY - r.top - 18 });
    } else {
      d.pos = { x: Math.max(0, d.point.x + dx), y: Math.max(0, d.point.y + dy) };
      draw({ ...d.pos, id: d.point.task.id });
    }
  }
  function finish(e, cancel = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    draw(null);
    if (cancel) return pick("");
    if (d.connecting) {
      if (!d.moved) return;
      const id = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-node]")?.dataset.node;
      if (id && id !== picked) setAfter(id, d.point.task.id);
      pick("");
    } else if (d.pos) {
      patch({ nodePositions: { ...p.nodePositions, [d.point.task.id]: d.pos } });
    } else if (picked && picked !== d.point.task.id) {
      setAfter(d.point.task.id, picked);
    } else pick("");
  }
  const at = (a) => line?.id === a.task.id ? line : a;

  return (
    <div className="diagram" onKeyDown={(e) => { if (e.key === "Escape") pick(""); }}>
      <button className="autolayout quiet" title="Auto layout" aria-label="Auto layout"
        onClick={() => { patch({ nodePositions: {}, diagramFocus: "" }); pick(""); canvas.current?.parentElement.scrollTo(0, 0); }}>
        <LayoutGrid />
      </button>
      {!nodes.length && <p className="muted">Drop a task or image here.</p>}
      <div className="graphscroll">
        <div ref={canvas} className="canvas" style={{ width: g.width, height: g.height }}
          onPointerMove={move} onPointerUp={(e) => finish(e)} onPointerCancel={(e) => finish(e, true)}
          onPointerDown={(e) => { if (e.target === e.currentTarget) pick(""); }}>
          <svg width={g.width} height={g.height}>
            {g.edges.map(([a, b]) => {
              const d = path(at(a), at(b));
              const label = "Remove link: " + a.task.title + " blocks " + b.task.title;
              return (
                <g key={b.task.id} className="edge" role="button" aria-label={label} tabIndex={0}
                  onClick={() => setAfter(b.task.id, "")}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setAfter(b.task.id, ""); }}>
                  <title>{label}</title>
                  <path d={d} stroke="transparent" strokeWidth="16" />
                  <path d={d + " m-6 -4 l6 4 -6 4"} stroke="currentColor" strokeWidth="1.6" />
                </g>
              );
            })}
            {source && line && !line.id && <path d={path(source, line)} stroke="var(--accent)" strokeWidth="2" fill="none" />}
          </svg>
          {g.points.map((point) => {
            const { task: t } = point;
            const asset = assets.includes(t);
            return (
              <div key={t.id} className={"node" + (t.status === 2 ? " done" : "") + (picked === t.id ? " on" : "")}
                data-node={t.id} style={{ left: at(point).x, top: at(point).y }}
                onPointerDown={(e) => begin(e, point, false)}>
                {asset ? <>
                  <button className="assetnode" title={t.name} draggable
                    onDragStart={(e) => startDrag(e, t)} onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => openAsset(p.id, t, say)}>
                    {t.kind === "image" ? <AssetImage project={p.id} asset={t} /> : t.name}
                  </button>
                  <button className="nodehandle quiet" title="Remove node" onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => patch({ diagramAssets: assets.filter((a) => a !== t) })}><X /></button>
                </> : <>
                  <button className="nodetitle" title={t.title}
                    onClick={(e) => {
                      if (e.detail === 0 && picked && picked !== t.id) setAfter(t.id, picked);
                    }}>{t.title}</button>
                  <button className="nodehandle" title={t.title + " blocks…"} aria-label={t.title + " blocks"}
                    onPointerDown={(e) => begin(e, point, true)}
                    onClick={(e) => { if (e.detail === 0) pick(t.id); }} />
                </>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
