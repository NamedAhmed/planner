import React, { useState } from "react";
import { layout } from "./diagramModel.js";

export default function DiagramPanel({ p, patch }) {
  const [picked, pick] = useState("");
  const g = layout(p.tasks);
  const link = (target, sourceId) => {
    if (target.id === sourceId) return;
    patch({ tasks: p.tasks.map((t) => (t.id === target.id ? { ...t, after: sourceId } : t)) });
  };
  if (!g.points.length)
    return <p className="muted">Add tasks to see how they depend on each other.</p>;
  return (
    <div className="diagram">
      <div className="canvas" style={{ width: g.width, height: g.height }}>
        <svg width={g.width} height={g.height} aria-hidden="true">
          {g.edges.map(([a, b]) => {
            const x = a.x + 156,
              y = a.y + 18,
              ex = b.x - 4,
              ey = b.y + 18;
            return (
              <path
                key={b.task.id}
                d={`M${x} ${y} C${x + 22} ${y} ${ex - 22} ${ey} ${ex} ${ey} m-6 -4 l6 4 -6 4`}
                stroke={a.task.status === 2 ? "var(--accent)" : "#ffffff60"}
                strokeWidth="1.5"
                fill="none"
              />
            );
          })}
        </svg>
        {g.points.map(({ task: t, x, y }) => (
          <button
            key={t.id}
            className={"node" + (t.status === 2 ? " done" : "") + (picked === t.id ? " on" : "")}
            style={{ left: x, top: y }}
            draggable
            title={t.title}
            onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              link(t, e.dataTransfer.getData("text/plain"));
            }}
            onClick={() => {
              // Tap one task, then another: the first becomes the second's prerequisite.
              if (picked && picked !== t.id) {
                link(t, picked);
                pick("");
              } else pick(picked === t.id ? "" : t.id);
            }}
          >
            {t.title}
          </button>
        ))}
      </div>
      <small className="muted">Drag or tap a task, then the one that depends on it.</small>
    </div>
  );
}
