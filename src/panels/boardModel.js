import { uid } from "../model.js";

export const blankBoard = (name) => ({ id: uid(), name, items: [] });

export function boardsOf(p) {
  if (p.boards?.length) return p.boards;
  const strokes = p.lines.map((points, i) => ({
    kind: "stroke", points, color: p.inkColors?.[i] || "#82cfff", id: "line-" + i,
  }));
  const labels = (p.sketchLabels || []).map((a, i) => ({ ...a, kind: "text", id: "label-" + i }));
  return [{ id: "home", name: "Page 1", items: [...strokes, ...labels] }];
}

export function boardOf(p) {
  const boards = boardsOf(p);
  return boards.find((b) => b.id === p.activeBoard) || boards[0];
}

export function changeBoard(p, change) {
  const id = boardOf(p).id;
  return { boards: boardsOf(p).map((b) => b.id === id ? { ...b, ...change } : b) };
}

export function placeItems(p, assets, point = { x: 450, y: 230 }) {
  const items = assets.map((asset, i) => {
    const width = asset.kind === "image" ? Math.min(320, 290 / asset.ratio) : 280;
    const height = asset.kind === "image" ? width * asset.ratio : 68;
    return {
      ...asset, id: uid(), width, height,
      x: Math.round(point.x - width / 2 + i * 24),
      y: Math.round(point.y - height / 2 + i * 24),
    };
  });
  return changeBoard(p, { items: [...boardOf(p).items, ...items] });
}

export function boardPoint(svg, x, y) {
  const matrix = svg?.getScreenCTM();
  if (!matrix) return;
  const pt = new DOMPoint(x, y).matrixTransform(matrix.inverse());
  return { x: Math.round(pt.x), y: Math.round(pt.y) };
}

export const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export const between = (a, b) => ({
  x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y),
});
export function union(boxes) {
  if (!boxes.length) return null;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const b of boxes) {
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.width);
    bottom = Math.max(bottom, b.y + b.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
export const contains = (a, b, pad = 0) => b.x >= a.x - pad && b.y >= a.y - pad &&
  b.x + (b.width || 0) <= a.x + a.width + pad && b.y + (b.height || 0) <= a.y + a.height + pad;

const cache = new WeakMap();
let measure;
export function textLines(text, size, width = Infinity) {
  measure ||= document.createElement("canvas").getContext("2d");
  measure.font = '500 ' + size + 'px "Inter Variable", system-ui';
  const lines = [];
  let longest = 0;
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const token of paragraph.split(/(\s+)/)) {
      if (measure.measureText(line + token).width > width && line) {
        lines.push(line.trimEnd());
        line = "";
      }
      if (measure.measureText(token).width > width) {
        for (const char of token) {
          if (measure.measureText(line + char).width > width) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      } else if (line || token.trim()) line += token;
    }
    lines.push(line);
    longest = Math.max(longest, measure.measureText(line).width);
  }
  return { lines, longest };
}

function unrotated(a) {
  if (cache.has(a)) return cache.get(a);
  let { x = 0, y = 0, width, height, sx = 1, sy = 1 } = a;
  if (a.kind === "stroke") {
    const box = union(a.points.trim().split(/\s+/).map(pair => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y, width: 0, height: 0 };
    }));
    x += (box.x - 2.5) * sx;
    y += (box.y - 2.5) * sy;
    width = box.width + 5;
    height = box.height + 5;
  } else if (a.kind === "text") {
    const { lines, longest } = textLines(a.text, 26);
    y -= 24 * sy;
    width = Math.max(12, longest);
    height = lines.length * 32;
  }
  const box = { x, y, width: width * sx, height: height * sy };
  cache.set(a, box);
  return box;
}

function rotate(p, origin, degrees) {
  if (!degrees) return p;
  const r = degrees * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
  const x = p.x - origin.x, y = p.y - origin.y;
  return { x: origin.x + x * cos - y * sin, y: origin.y + x * sin + y * cos };
}

const anchor = a => ({ x: a.x || 0, y: a.y || 0 });
export function bounds(a) {
  const b = unrotated(a);
  if (!a.rotation) return b;
  const c = rotate(center(b), anchor(a), a.rotation);
  const r = a.rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(r)), sin = Math.abs(Math.sin(r));
  const width = b.width * cos + b.height * sin, height = b.width * sin + b.height * cos;
  return { x: c.x - width / 2, y: c.y - height / 2, width, height };
}

// Intersect the center-to-center ray with each object's actual boundary.
function boundary(item, towards, fallback) {
  if (!item) return fallback;
  const b = unrotated(item), c = center(bounds(item));
  const dx = towards.x - c.x, dy = towards.y - c.y;
  const local = rotate(towards, c, -item.rotation);
  const u = 2 * Math.abs(local.x - c.x) / b.width, v = 2 * Math.abs(local.y - c.y) / b.height;
  const divisor = item.kind === "ellipse" ? Math.hypot(u, v) : item.kind === "diamond" ? u + v : Math.max(u, v);
  if (!divisor) return c;
  const scale = 1 / divisor + 4 / Math.hypot(dx, dy);
  return { x: c.x + dx * scale, y: c.y + dy * scale };
}
export function endpoints(a, index) {
  const from = index.get(a.start.id), to = index.get(a.end.id);
  return [
    boundary(from, to ? center(bounds(to)) : a.end, a.start),
    boundary(to, from ? center(bounds(from)) : a.start, a.end),
  ];
}
export function layout(items) {
  const index = new Map(items.map(a => [a.id, a]));
  const boxes = new Map(items.map(a => [a.id, a.kind === "arrow" ? between(...endpoints(a, index)) : bounds(a)]));
  return { index, boxes, area: union([...boxes.values()]) };
}
export function targetAt(items, point, padding, exclude) {
  const inside = (a, pad) => contains(unrotated(a), rotate(point, anchor(a), -a.rotation), pad);
  const hit = a => a.id !== exclude && a.kind !== "arrow" && a.kind !== "stroke" &&
    inside(a, padding);
  const target = items.findLast(a => a.kind !== "frame" && hit(a)) ||
    items.findLast(a => a.kind === "frame" && hit(a) && !inside(a, -padding));
  return target ? { ...point, id: target.id } : point;
}

export function expand(items, ids, boxes, frames = false) {
  const set = new Set(ids);
  const regions = frames ? items.filter(a => set.has(a.id) && a.kind === "frame").map(a => boxes.get(a.id)) : [];
  const groups = new Set();
  for (const a of items) {
    if (regions.some(b => contains(b, boxes.get(a.id)))) set.add(a.id);
    if (set.has(a.id) && a.group) groups.add(a.group);
  }
  for (const a of items) if (groups.has(a.group)) set.add(a.id);
  return [...set];
}

export function moveItem(a, dx, dy, scale = 1, origin = { x: 0, y: 0 }, degrees = 0) {
  const map = p => rotate({
    x: origin.x + ((p.x || 0) - origin.x) * scale + dx,
    y: origin.y + ((p.y || 0) - origin.y) * scale + dy,
  }, origin, degrees);
  if (a.kind === "arrow") return { ...a, start: { ...a.start, ...map(a.start) }, end: { ...a.end, ...map(a.end) } };
  if (degrees) a = { ...a, rotation: (a.rotation || 0) + degrees };
  return { ...a, ...map(a), sx: (a.sx || 1) * scale, sy: (a.sy || 1) * scale };
}
export function cloneItems(items, dx, dy) {
  const ids = new Map(items.map(a => [a.id, uid()]));
  const groups = new Map();
  const remap = p => ids.has(p.id) ? { ...p, id: ids.get(p.id) } : { x: p.x, y: p.y };
  return items.map(a => {
    const b = moveItem(a, dx, dy);
    b.id = ids.get(a.id);
    if (a.group) {
      if (!groups.has(a.group)) groups.set(a.group, uid());
      b.group = groups.get(a.group);
    }
    if (a.kind === "arrow") {
      b.start = remap(b.start);
      b.end = remap(b.end);
    }
    return b;
  });
}

export function snap(box, others, dx, dy, tolerance) {
  const guides = [];
  function axis(key, size, delta) {
    const start = box[key] + delta;
    let closest = tolerance, shift = 0, guide;
    for (const b of others) {
      if (b.disabled) continue;
      for (const i of [0, 0.5, 1]) {
        const value = b[key] + i * b[size];
        for (const j of [0, 0.5, 1]) {
          const diff = value - start - j * box[size];
          if (Math.abs(diff) < closest) {
            closest = Math.abs(diff);
            shift = diff;
            guide = { key, value, b };
          }
        }
      }
    }
    if (guide) guides.push(guide);
    return delta + shift;
  }
  return { dx: axis("x", "width", dx), dy: axis("y", "height", dy), guides };
}

export const templates = ["Moodboard", "User flow", "Storyboard", "Mind map", "Retro", "Wireframe kit"];
export function template(name) {
  const items = [];
  function add(kind, text, x, y, width, height, color = "var(--accent)") {
    const a = { id: uid(), kind, text, x, y, width, height, color };
    items.push(a);
    return a;
  }
  function arrow(from, to) {
    items.push({ id: uid(), kind: "arrow", color: "var(--muted)",
      start: { ...center(from), id: from.id }, end: { ...center(to), id: to.id } });
  }
  const colors = ["var(--accent)", "var(--done, var(--accent))", "var(--muted)"];
  if (name === "Moodboard") {
    add("frame", "References", 0, 0, 420, 360);
    add("frame", "Details", 440, 0, 260, 200);
    add("frame", "Palette", 440, 240, 260, 120);
    colors.forEach((color, i) => add("ellipse", "", 458 + i * 78, 265, 68, 68, color));
    add("sticky", "Direction", 22, 188, 166, 150);
  } else if (name === "User flow") {
    const a = add("ellipse", "Start", 0, 100, 140, 84);
    const b = add("box", "Action", 210, 100, 150, 84);
    const c = add("diamond", "Ready?", 430, 69, 160, 146);
    arrow(a, b);
    arrow(b, c);
    arrow(c, add("box", "Yes", 680, 0, 140, 84, colors[1]));
    arrow(c, add("box", "No", 680, 200, 140, 84, colors[2]));
  } else if (name === "Mind map") {
    const root = add("ellipse", "Idea", 270, 120, 180, 110);
    ["Why", "Who", "What", "How"].forEach((t, i) =>
      arrow(root, add("box", t, (i % 2) * 560, Math.floor(i / 2) * 260, 160, 90, colors[i % 3])));
  } else if (name === "Wireframe kit") {
    add("frame", "Screen", 0, 0, 300, 420);
    add("box", "Header", 16, 16, 268, 54, colors[2]);
    add("box", "Image", 16, 88, 268, 170, colors[2]);
    add("text", "Headline", 16, 305, 0, 0, "currentColor");
    add("box", "Continue", 16, 342, 268, 60);
    add("frame", "Components", 360, 0, 250, 420);
    add("ellipse", "", 382, 24, 64, 64);
    add("box", "Card", 382, 112, 206, 122, colors[2]);
    add("box", "Input", 382, 258, 206, 54, colors[2]);
    add("box", "Button", 382, 336, 206, 54);
  } else if (name === "Retro") {
    ["Keep", "Change", "Try"].forEach((t, i) => {
      add("frame", t, i * 248, 0, 228, 360, colors[i]);
      add("sticky", "", i * 248 + 24, 24, 180, 146, colors[i]);
    });
  } else if (name === "Storyboard") {
    ["Opening", "Action", "Ending"].forEach((t, i) => {
      add("frame", "Shot " + (i + 1), i * 284, 0, 264, 150);
      add("text", t, i * 284, 192, 0, 0, "currentColor");
    });
  }
  return items;
}
