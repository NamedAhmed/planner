import { useCallback, useEffect, useState } from "react";
import { convex } from "./client.js";
import { api } from "../../convex/_generated/api.js";

export function useInk(room, page, enabled) {
  const [peerId] = useState(() => crypto.randomUUID());
  const [rows, setRows] = useState([]);
  useEffect(() => {
    setRows([]);
    if (!enabled || !convex) return;
    const watch = convex.watchQuery(api.ink.list, { room, page });
    let timer;
    const read = () => {
      clearTimeout(timer);
      try {
        const next = (watch.localQueryResult() || []).filter(r => r.peerId !== peerId);
        setRows(next);
        if (next.length) timer = setTimeout(() => setRows([]), 10000);
      } catch { setRows([]); }
    };
    const stop = watch.onUpdate(read);
    read();
    return () => { stop(); clearTimeout(timer); };
  }, [room, page, peerId, enabled]);
  const send = useCallback((strokeId, points, color) => {
    if (!convex?.connectionState().isWebSocketConnected) return;
    // Limit preview traffic on long gestures. The final stroke retains every point.
    if (points.length > 16384) points = points.slice(points.indexOf(" ", points.length - 16384) + 1);
    convex.mutation(api.ink.sample, { room, page, peerId, strokeId, points, color }).catch(() => {});
  }, [room, page, peerId]);
  return [rows, send];
}
