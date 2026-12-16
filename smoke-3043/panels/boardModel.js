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
