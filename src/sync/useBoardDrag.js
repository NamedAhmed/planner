import { useLayoutEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { useLive } from "./live.jsx";
import { endpoints, moveItem } from "../panels/boardModel.js";
import { connector, transform } from "../panels/BoardItems.jsx";

const interval = 64;
const pose = a => a.kind === "arrow" ? JSON.stringify([a.start, a.end]) : transform(a);

export function captureMove(svg, items, moving) {
  const nodes = new Map(Array.from(svg.querySelectorAll("[data-item]"), n => [n.dataset.item, n]));
  const arrows = items.filter(a => a.kind === "arrow" &&
    (moving.has(a.id) || moving.has(a.start.id) || moving.has(a.end.id)));
  return { nodes, arrows, moving: items.filter(a => moving.has(a.id)) };
}

export function renderMove(d, map, local) {
  for (const a of d.moving) {
    if (a.kind !== "arrow" && map.has(a.id) && !local?.has(a.id))
      d.nodes.get(a.id)?.setAttribute("transform", transform(map.get(a.id)));
  }
  for (const a of d.arrows) {
    if (map.has(a.id) && !local?.has(a.id))
      d.nodes.get(a.id)?.firstChild.setAttribute("points", connector(map.get(a.id), map));
  }
}

export function useBoardDrag(page, svg, index, gesture) {
  const live = useLive();
  const reduced = useReducedMotion();
  const saved = useRef(index);
  const streams = useRef(new Map());

  // A saved geometry change supersedes the preview, including late packets.
  useLayoutEffect(() => {
    saved.current = index;
    for (const stream of streams.current.values()) {
      if (!stream.matches(index)) stream.clear();
    }
  }, [index]);

  useLayoutEffect(() => {
    if (!live) return;
    const peers = streams.current;
    const receive = ({ id, page: target, base, delta, origin, token }) => {
      if (target !== page || !Array.isArray(base) || !base.length ||
          !Array.isArray(delta) || delta.length !== 4 || !delta.every(Number.isFinite) ||
          !Number.isFinite(origin?.x) || !Number.isFinite(origin?.y) || delta[2] <= 0) return;
      const map = saved.current;
      let stream = peers.get(id);
      if (!stream || stream.token !== token) {
        const matches = items => base.every(pair => Array.isArray(pair) &&
          items.has(pair[0]) && pose(items.get(pair[0])) === pair[1]);
        if (!matches(map)) return;
        stream?.clear();
        const capture = captureMove(svg.current, [...map.values()], new Set(base.map(pair => pair[0])));
        const paint = items => {
          const local = gesture.current;
          renderMove(capture, items, local?.moving && new Set([...local.moving, ...local.arrows].map(a => a.id)));
        };
        stream = { token, matches, value: [0, 0, 1, 0], clear() {
          stream.animation?.stop();
          clearTimeout(stream.timer);
          peers.delete(id);
          paint(saved.current);
        }, draw(value) {
          stream.value = value;
          const [dx, dy, scale, degrees] = value;
          const preview = new Map(saved.current);
          for (let a of capture.moving) {
            if (a.kind === "arrow" && capture.moving.length === 1) {
              const [start, end] = endpoints(a, saved.current);
              a = { ...a, start, end };
            }
            preview.set(a.id, moveItem(a, dx, dy, scale, origin, degrees));
          }
          paint(preview);
        } };
        peers.set(id, stream);
      }
      clearTimeout(stream.timer);
      stream.timer = setTimeout(stream.clear, 1500);
      stream.animation?.stop();
      const from = stream.value;
      delta[3] -= 360 * Math.round((delta[3] - from[3]) / 360);
      if (reduced) stream.draw(delta);
      else stream.animation = animate(0, 1, { duration: interval / 1000, ease: "linear",
        onUpdate: t => stream.draw(delta.map((n, i) => from[i] + (n - from[i]) * t)) });
    };
    live.drags.add(receive);
    return () => {
      live.drags.delete(receive);
      for (const stream of peers.values()) stream.clear();
    };
  }, [live, page, reduced, svg, gesture]);

  return (d, origin, dx, dy, scale, degrees) => {
    if (!live || d.outside) return;
    const now = performance.now();
    if (now - d.sentAt < interval) return;
    d.sentAt = now;
    d.broadcast ??= { token: crypto.randomUUID(), page, origin: { x: origin.x, y: origin.y },
      base: d.moving.map(a => [a.id, pose(a)]) };
    live.post("drag", { ...d.broadcast, delta: [dx, dy, scale, degrees] });
  };
}
