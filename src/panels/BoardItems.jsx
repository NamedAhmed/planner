import React, { memo, useMemo } from "react";
import { useAsset } from "./assets.jsx";
import { arrowPoints } from "../drawing.js";
import { endpoints, textLines } from "./boardModel.js";

export const legacyImage = {
  id: "legacy", kind: "image", legacy: true, name: "Reference",
  width: 900, height: 460, x: 0, y: 0, ratio: 460 / 900,
};
export const transform = (a) =>
  "translate(" + (a.x || 0) + " " + (a.y || 0) + ") rotate(" + (a.rotation || 0) + ") scale(" + (a.sx || 1) + " " + (a.sy || 1) + ")";

function Picture({ project, item }) {
  const src = useAsset(project, item);
  if (!src && item.legacy) return null;
  return src ? (
    <image href={src} width={item.width} height={item.height} preserveAspectRatio={item.legacy ? "xMidYMid meet" : "none"} />
  ) : (
    <text y="26" fill="var(--muted)" fontSize="22">{item.name} (local file)</text>
  );
}

function Caption({ text, width, height, size = 21, left = 0, centered = false, top = false }) {
  let lines, count;
  do {
    lines = textLines(text, size, width).lines;
    count = Math.max(1, Math.floor(height / (size * 1.24)));
    if (lines.length <= count || size <= 15) break;
    size -= 2;
  } while (true);
  if (lines.length > count) lines[count - 1] = lines[count - 1].slice(0, -1) + "…";
  const y = top ? size : (height - Math.min(lines.length, count) * size * 1.24) / 2 + size;
  return <text fill="currentColor" fontSize={size} fontWeight="500" textAnchor={centered ? "middle" : "start"}>
    {lines.slice(0, count).map((line, i) =>
      <tspan key={i} x={centered ? width / 2 : left} y={y + i * size * 1.24}>{line}</tspan>)}
  </text>;
}

const flagColor = ["", "var(--muted)", "var(--warning, var(--accent))", "var(--danger, var(--accent))"];

function Card({ item: a, task, member }) {
  const live = a.kind === "task";
  const title = live ? task?.title || "Task unavailable" : a.title || a.name || a.url;
  const status = task?.status || 0;
  const color = status === 2 ? "var(--done, var(--accent))" : status === 1 ? "var(--doing, var(--accent))" : "var(--faint)";
  const inset = live ? 50 : 16;
  const steps = live && task?.steps?.length ? task.steps : null;
  const done = status === 2 ? 1 : steps ? steps.filter((x) => x.done).length / steps.length : 0;
  const level = live ? task?.priority || 0 : 0;
  const avatarRoom = member ? 54 : 16;
  const flagRoom = level ? 30 : 0;
  const barW = a.width - inset - 18;
  return <>
    <title>{title}</title>
    <rect width={a.width} height={a.height} fill="var(--panel)" rx="12" stroke="var(--line)" strokeWidth="2" />
    {live && <g transform={`translate(26 ${a.height / 2})`} data-status={task?.id} style={{ cursor: "pointer" }}>
      <circle r="20" fill="transparent" />
      <circle r="11" stroke={color} strokeWidth="2.5" fill={status === 2 ? color : "none"} />
      {status === 1 && <path d="M0 -8A8 8 0 0 1 0 8Z" fill={color} />}
      {status === 2 && <path d="M-5 0l3 3 7-7" stroke="var(--panel)" fill="none" strokeWidth="2.5" />}
    </g>}
    <Caption text={title} size={19} width={a.width - inset - avatarRoom - flagRoom} height={a.height - (steps ? 8 : 0)} left={inset} />
    {level > 0 && <g transform={`translate(${a.width - avatarRoom - 22} ${a.height / 2 - (steps ? 13 : 9)})`} data-flag={level}>
      <title>{["", "Low", "Medium", "High"][level] + " priority"}</title>
      <path d="M2 17V2.5s1.6-1 4-1 4.4 2 7 2 3.5-1 3.5-1v8s-1 1-3.5 1-4.6-2-7-2-4 1-4 1"
        stroke={flagColor[level]} fill={level === 3 ? flagColor[level] : "none"} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </g>}
    {steps && <g transform={`translate(${inset} ${a.height - 15})`} data-progress={Math.round(done * 100)}>
      <rect width={barW} height="4" rx="2" fill="currentColor" fillOpacity=".12" />
      {done > 0 && <rect width={barW * done} height="4" rx="2" fill="var(--done, var(--accent))" />}
      {status === 1 && done < 1 && <rect x={barW * done} width={barW * (1 - done)} height="4" rx="2" fill="var(--doing, var(--accent))" fillOpacity=".45" />}
    </g>}
    {member && <g transform={`translate(${a.width - 28} ${a.height / 2})`}>
      <title>{member.name || member.email}</title>
      <circle r="16" fill={member.color || "var(--accent)"} />
      <text textAnchor="middle" fontSize="16" y="6" fontWeight="600" fill="var(--panel)">
        {(member.name || member.email || "?")[0].toUpperCase()}
      </text>
      {member.image && <image href={member.image} x="-16" y="-16" width="32" height="32"
        preserveAspectRatio="xMidYMid slice" clipPath="circle(16px at 0px 0px)" data-avatar="" />}
    </g>}
  </>;
}

export function connector(a, index) {
  const [start, end] = endpoints(a, index);
  return arrowPoints(start.x, start.y, end.x, end.y);
}
function Shape({ item: a, project, task, member, points }) {
  const { kind, width: w, height: h, color, text = "" } = a;
  if (kind === "image") return <Picture project={project} item={a} />;
  if (kind === "stroke" || kind === "arrow") return (
    <polyline points={points || a.points} fill="none" stroke={color} strokeWidth={kind === "arrow" ? 3 : 5}
      strokeLinejoin="round" strokeLinecap="round" />
  );
  if (kind === "text") return <text fill={color} fontSize="26" fontWeight="500">
    {text.split("\n").map((s, i) => <tspan key={i} x="0" y={32 * i}>{s}</tspan>)}
  </text>;
  if (kind === "frame") return <>
    <rect width={w} height={h} fill="none" stroke={color} strokeOpacity=".6" rx="6" strokeWidth="2" />
    <text fill={color} y="-10" fontSize="19" fontWeight="500">{text || "Frame"}</text>
  </>;
  if (kind === "sticky") return <>
    <title>{text}</title>
    <rect width={w} height={h} rx="5" fill="var(--panel)" />
    <rect width={w} height={h} rx="5" fill={color} fillOpacity=".24" />
    <path d={`M${w - 18} ${h}v-14q0-4 4-4h14Z`} fill={color} fillOpacity=".65" />
    <g transform="translate(15 12)"><Caption text={text} width={w - 30} height={h - 26} top /></g>
  </>;
  if (["box", "ellipse", "diamond"].includes(kind)) {
    const style = { stroke: color, strokeWidth: 2.5, fill: color, fillOpacity: 0.13 };
    const padding = kind === "diamond" ? .22 : kind === "ellipse" ? .14 : .06;
    return <>
      <title>{text}</title>
      {kind === "ellipse" ? <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...style} /> :
        kind === "diamond" ? <polygon points={[[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]].join(" ")} {...style} /> :
          <rect width={w} height={h} rx={Math.min(12, w / 5, h / 5)} {...style} />}
      <g transform={`translate(${w * padding} ${h * padding})`}>
        <Caption text={text} width={w * (1 - padding * 2)} height={h * (1 - padding * 2)} centered />
      </g>
    </>;
  }
  return <Card item={a} task={task} member={member} />;
}

const Item = memo(function Item(props) {
  const { item } = props;
  return <g data-item={item.id} data-kind={item.kind} transform={transform(item)}>
    <Shape {...props} />
  </g>;
});

export default memo(function BoardItems({ p, board }) {
  const tasks = useMemo(() => new Map(p.tasks.map(t => [t.id, t])), [p.tasks]);
  const members = useMemo(() => new Map(p.members?.map(m => [m.id, m])), [p.members]);
  const index = useMemo(() => new Map(board.items.map(a => [a.id, a])), [board.items]);
  return <>
    {board.id === "home" && !board.legacyEdited && <Item item={legacyImage} project={p.id} />}
    {board.items.map(a => {
      const task = a.kind === "task" ? tasks.get(a.taskId) : null;
      return <Item key={a.id} item={a} project={p.id} task={task} member={members.get(task?.assignee)}
        points={a.kind === "arrow" ? connector(a, index) : undefined} />;
    })}
  </>;
});
