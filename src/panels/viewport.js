// Shared pan/zoom maths for the whiteboard and diagram.
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

/** Clamp to 10%-400%, but never fight a zoom that is already outside (fit on huge boards). */
export function clampZoom(zoom, from = 1) {
  return Math.min(Math.max(MAX_ZOOM, from), Math.max(Math.min(MIN_ZOOM, from), zoom));
}

/** "zoom" for mouse wheels and pinch, "pan" for trackpad two-finger scroll. */
export function wheelIntent(e) {
  if (e.ctrlKey || e.metaKey) return "zoom";
  if (e.deltaMode !== 0) return "zoom";
  if (e.deltaX !== 0 || !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 50) return "pan";
  return "zoom";
}

export function wheelFactor(e) {
  if (e.ctrlKey || e.metaKey) return Math.exp(-e.deltaY / 260);
  const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  return Math.exp(-Math.max(-240, Math.min(240, dy)) / 500);
}

/** Whiteboard camera {x,y,zoom}: x,y is the board point at the viewport centre. Keeps `point` fixed on screen. */
export function zoomAround(view, factor, point = view) {
  const zoom = clampZoom(view.zoom * factor, view.zoom);
  return { zoom, x: point.x + (view.x - point.x) * view.zoom / zoom,
    y: point.y + (view.y - point.y) * view.zoom / zoom };
}

/** Screen-space camera {x,y,k}: screen = world * k + (x,y). Keeps screen point (px,py) fixed. */
export function zoomScreen(view, factor, px, py) {
  const k = clampZoom(view.k * factor, view.k);
  return { k, x: px - (px - view.x) * k / view.k, y: py - (py - view.y) * k / view.k };
}
