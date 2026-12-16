import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convex, syncEnabled } from "./client.js";
import { api } from "../../convex/_generated/api.js";
import { mergeProjects } from "./merge.js";
import { getGuest, shareUrl, isUuid } from "./join.js";

const DEBOUNCE = 600;
const BEAT = 8000; // presence heartbeat
const STALE = 25000; // a peer is gone after this long without a heartbeat
const BIG = 800_000; // docs over this move large data: images to Convex file storage
const cache = new Map(); // data URL -> "cvx:<storageId>"

/** Upload big inline images so the stored doc stays under the 1 MiB row limit. */
async function externalize(x) {
  if (typeof x === "string") {
    if (!x.startsWith("data:") || x.length < 50_000) return x;
    if (cache.has(x)) return cache.get(x);
    const url = await convex.mutation(api.projects.generateUploadUrl, {});
    const blob = await (await fetch(x)).blob();
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
    const { storageId } = await res.json();
    cache.set(x, "cvx:" + storageId);
    return "cvx:" + storageId;
  }
  if (Array.isArray(x)) return Promise.all(x.map(externalize));
  if (x && typeof x === "object") {
    const out = {};
    for (const [k, y] of Object.entries(x)) out[k] = await externalize(y);
    return out;
  }
  return x;
}

/**
 * useProjectSync(project, onRemote, opts)
 *  - project: current doc. share() publishes it once, opts.active keeps it in sync.
 *  - onRemote(merged): called with the merged doc when a remote change changes local state.
 * Returns { status: "off"|"local"|"connecting"|"live"|"offline"|"error", peers, share, setViewing }.
 */
export function useProjectSync(project, onRemote, opts = {}) {
  const [status, setStatus] = useState(syncEnabled ? "local" : "off");
  const [peers, setPeers] = useState([]);
  const [online, setOnline] = useState(true);
  const id = project?.id;
  const me = useMemo(() => getGuest(), []);
  const ref = useRef({ project, onRemote, lastSent: "", viewing: "", beat: null });
  ref.current.project = project;
  ref.current.onRemote = onRemote;

  // Merge a remote doc into the current local one. Local newer edits always survive.
  const merge = useCallback((remote) => {
    const cur = ref.current.project;
    if (!cur || !remote) return;
    const merged = mergeProjects(cur, { ...remote, id: cur.id });
    if (JSON.stringify(merged) !== JSON.stringify(cur)) {
      const m = JSON.stringify(merged);
      if (m === JSON.stringify({ ...remote, id: cur.id })) ref.current.lastSent = m; // remote already has it all
      ref.current.onRemote?.(merged);
    }
  }, []);

  const active = syncEnabled && opts.active && isUuid(id);

  // live doc + connection state
  useEffect(() => {
    if (!active) return;
    let dead = false;
    setStatus("connecting");
    const w = convex.watchQuery(api.projects.get, { id });
    const stop = w.onUpdate(() => {
      let r;
      try { r = w.localQueryResult(); } catch { setStatus("error"); return; }
      if (dead || r === undefined) return;
      setStatus((s) => (s === "connecting" || s === "error" ? "live" : s));
      if (r?.doc) merge(r.doc);
    });
    const unConn = convex.subscribeToConnectionState((s) => setOnline(s.isWebSocketConnected));
    return () => { dead = true; stop(); unConn(); setPeers([]); };
  }, [id, active, merge]);

  useEffect(() => {
    if (!active) return;
    setStatus((s) => (s === "local" ? s : online ? (s === "offline" ? "live" : s) : "offline"));
  }, [online, active]);

  const publish = useCallback(async (json) => {
    if (ref.current.lastSent === json) return true;
    try {
      let doc = JSON.parse(json);
      if (json.length > BIG) doc = await externalize(doc);
      await convex.mutation(api.projects.save, { id, doc });
      if (ref.current.project?.id === id) {
        ref.current.lastSent = json;
        setStatus((s) => (s === "error" ? "live" : s));
      }
      return true;
    } catch {
      if (ref.current.project?.id === id) setStatus("error");
      return false;
    }
  }, [id]);

  // Debounce edits. The server merges, so there is no revision to chase.
  useEffect(() => {
    if (!active || !project) return;
    const json = JSON.stringify(project);
    if (json === ref.current.lastSent) return;
    const t = setTimeout(() => publish(json), DEBOUNCE);
    return () => clearTimeout(t);
  }, [project, active, publish]);

  // presence: heartbeat + list, expiring peers locally
  useEffect(() => {
    if (!active) return;
    let raw = [];
    const show = () =>
      setPeers(raw.filter((x) => x.id !== me.id && x.seen > Date.now() - STALE)
        .map(({ id, name, color, taskId }) => ({ id, name, color, taskId })));
    const beat = () => {
      const g = getGuest();
      convex.mutation(api.presence.heartbeat, {
        room: id, peerId: me.id, name: g.name || "Guest", color: me.color, taskId: ref.current.viewing || "",
      }).catch(() => {});
    };
    ref.current.beat = beat;
    beat();
    const w = convex.watchQuery(api.presence.list, { room: id });
    const stop = w.onUpdate(() => { try { raw = w.localQueryResult() || []; show(); } catch {} });
    const t1 = setInterval(beat, BEAT);
    const t2 = setInterval(show, 5000);
    const leave = () => { convex.mutation(api.presence.leave, { room: id, peerId: me.id }).catch(() => {}); };
    window.addEventListener("pagehide", leave);
    return () => {
      ref.current.beat = null;
      clearInterval(t1); clearInterval(t2); stop();
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [id, active, me]);

  const share = useCallback(async () => {
    if (!syncEnabled || !isUuid(id)) return null;
    // A guest can open the link immediately, even before the next autosave.
    if (!active) setStatus("connecting");
    const saved = await publish(JSON.stringify(ref.current.project));
    return saved ? shareUrl(id) : null;
  }, [id, active, publish]);

  const setViewing = useCallback((taskId) => {
    ref.current.viewing = taskId || "";
    ref.current.beat?.();
  }, []);

  return { status, peers, share, setViewing };
}
