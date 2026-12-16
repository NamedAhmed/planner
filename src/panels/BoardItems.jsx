import React, { memo } from "react";
import { useAsset } from "./assets.jsx";

export const legacyImage = {
  id: "legacy", kind: "image", legacy: true, name: "Reference",
  width: 900, height: 460, x: 0, y: 0, ratio: 460 / 900,
};
export const transform = (a) =>
  "translate(" + (a.x || 0) + " " + (a.y || 0) + ") scale(" + (a.sx || 1) + " " + (a.sy || 1) + ")";

function Picture({ project, item }) {
  const src = useAsset(project, item);
  if (!src && item.legacy) return null;
  return src ? (
    <image href={src} width={item.width} height={item.height} preserveAspectRatio={item.legacy ? "xMidYMid meet" : "none"} />
  ) : (
    <text y="26" fill="var(--muted)" fontSize="22">{item.name} (local file)</text>
  );
}

function Shape({ item: a, project, task }) {
  if (a.kind === "image") return <Picture project={project} item={a} />;
  if (a.kind === "stroke") return (
    <polyline points={a.points} fill="none" stroke={a.color} strokeWidth="5"
      strokeLinejoin="round" strokeLinecap="round" />
  );
  if (a.kind === "text") return <text fill={a.color} fontSize="26" fontWeight="500">{a.text}</text>;
  const title = task?.title || a.title || a.name || "Task";
  return (
    <>
      <title>{title}</title>
      <rect width={a.width} height={a.height} fill="var(--raised)" rx="12" />
      {a.kind === "task" && <circle cx="26" cy="34" r="9" stroke="var(--faint)" strokeWidth="2" fill={task?.status === 2 ? "var(--done)" : task?.status === 1 ? "var(--doing)" : "none"} />}
      <text x={a.kind === "task" ? 48 : 18} y="41" fontSize="20" fill="var(--text)"
        {...(title.length > 19 ? { textLength: 210, lengthAdjust: "spacingAndGlyphs" } : {})}>
        {title.length > 25 ? title.slice(0, 24) + "…" : title}
      </text>
    </>
  );
}

const Item = memo(function Item({ item, project, task }) {
  return (
    <g data-item={item.id} transform={transform(item)}>
      <Shape item={item} project={project} task={task} />
    </g>
  );
});

export default function BoardItems({ p, board }) {
  return (
    <>
      {board.id === "home" && !board.legacyEdited && <Item item={legacyImage} project={p.id} />}
      {board.items.map((a) => <Item key={a.id} item={a} project={p.id}
        task={a.kind === "task" ? p.tasks.find((t) => t.id === a.taskId) : null} />)}
    </>
  );
}
