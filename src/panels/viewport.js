// Shared pan/zoom maths for the whiteboard and diagram.
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
/** Board units between background dots. */
export const GRID = 24;

/** Clamp to 10%-400%, but never fight a zoom that is already outside (fit on huge boards). */
export function clampZoom(zoom, from = 1) {
  return Math.min(Math.max(MAX_ZOOM, from), Math.max(Math.min(MIN_ZOOM, from), zoom));
}

/** Wheel delta in pixels: line mode counts 16px a line, page mode 800px a page. */
export function wheelDelta(e) {
  const m = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1;
  return { x: (e.deltaX || 0) * m, y: (e.deltaY || 0) * m };
}

/** Every plain wheel zooms, whatever the device. Shift+wheel pans sideways. */
export function wheelIntent(e) {
  return e.shiftKey && !e.ctrlKey && !e.metaKey ? "pan" : "zoom";
}

/** Exponential zoom factor for one wheel event. Ctrl/meta is a trackpad pinch: small deltas, more gain. */
export function wheelFactor(e) {
  const pinch = e.ctrlKey || e.metaKey, limit = pinch ? 40 : 240;
  const dy = Math.max(-limit, Math.min(limit, wheelDelta(e).y));
  return Math.exp(-dy * (pinch ? 0.01 : 0.0018));
}

/**
 * Wheel listener that never scrolls the page. Events are summed and applied once per
 * animation frame: apply({ factor, dx, clientX, clientY }) with the latest pointer.
 */
export function wheelHandler(apply, frame = (fn) => requestAnimationFrame(fn)) {
  let pending = null;
  return function onWheel(e) {
    e.preventDefault();
    if (!pending) {
      pending = { factor: 1, dx: 0 };
      frame(() => { const next = pending; pending = null; apply(next); });
    }
    if (wheelIntent(e) === "pan") {
      const d = wheelDelta(e);
      pending.dx += d.x || d.y;
    } else pending.factor *= wheelFactor(e);
    pending.clientX = e.clientX;
    pending.clientY = e.clientY;
  };
}

/** Dot opacity for a given on-screen dot spacing: gone before it turns into noise. */
export function dotOpacity(spacing) {
  return Math.max(0, Math.min(1, (spacing - 8) / 10));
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
