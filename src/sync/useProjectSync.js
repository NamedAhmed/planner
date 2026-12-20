import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convex, syncEnabled } from "./client.js";
import { api } from "../../convex/_generated/api.js";
import { canon, sharedDoc } from "./merge.js";
import { normalize } from "../model.js";
import { claimFor, getGuest, shareUrl, isUuid } from "./join.js";

const BATCH_MS = 65;
const BEAT = 8000; // presence heartbeat
const STALE = 25000; // a peer is gone after this long without a heartbeat
const claimArg = (id) => { const claim = claimFor(id); return claim ? { claim } : {}; };
const BIG = 800_000; // docs over this move large data: images to Convex file storage
const cache = new Map(); // data URL -> "cvx:<storageId>"

/** Upload big inline images so the stored doc stays under the 1 MiB row limit. */
async function externalize(x, id) {
  if (typeof x === "string") {
    if (!x.startsWith("data:") || x.length < 50_000) return x;
    if (cache.has(x)) return cache.get(x);
    const blob = await (await fetch(x)).blob();
    if (blob.size > 4 * 1024 * 1024) throw Error("Image exceeds 4 MiB");
    const storageId = await convex.action(api.projects.upload, { id, type: blob.type, bytes: await blob.arrayBuffer() });
    cache.set(x, "cvx:" + storageId);
    return "cvx:" + storageId;
  }
  if (Array.isArray(x)) return Promise.all(x.map(y => externalize(y, id)));
  if (x && typeof x === "object") {
    const out = {};
    for (const [k, y] of Object.entries(x)) out[k] = await externalize(y, id);
    return out;
  }
  return x;
}

/**
 * useProjectSync(project, onRemote, opts)
 *  - project: current doc. share() publishes it once, opts.active keeps it in sync.
 *  - onRemote(remote): the owner merges against the latest React state.
 * Returns { status: "off"|"local"|"connecting"|"live"|"offline"|"error", peers, share, setViewing }.
 */
export function useProjectSync(project, onRemote, opts = {}) {
  const [status, setStatus] = useState(syncEnabled ? "local" : "off");
  const [peers, setPeers] = useState([]);
  const [online, setOnline] = useState(true);
  const id = project?.id;
  // Signed-in people appear under their account id, so presence matches the people list.
  const selfId = opts.self?.id;
  const me = useMemo(() => {
    const g = getGuest();
    return selfId ? { ...g, id: selfId } : g;
  }, [selfId]);
  const ref = useRef({ project, onRemote, viewing: "", beat: null });
  ref.current.project = project;
  ref.current.onRemote = onRemote;
  ref.current.selfName = opts.self?.name;

  const queue = useMemo(() => ({ sent: "", pending: "", timer: null }), [id]);
  const [ready, setReady] = useState(null);

  const active = syncEnabled && opts.active && isUuid(id);

  // live doc + connection state
  useEffect(() => {
    if (!active) return;
    let dead = false;
    setStatus("connecting");
    setOnline(convex.connectionState().isWebSocketConnected);
    const w = convex.watchQuery(api.projects.get, { id });
    const read = () => {
      let r;
      try { r = w.localQueryResult(); } catch { setStatus("error"); return; }
      if (dead || r === undefined) return;
      setStatus(s => s === "connecting" ? "live" : s);
      if (r?.doc) {
        const remote = normalize({ ...r.doc, id });
        queue.sent = canon(sharedDoc(remote));
        ref.current.onRemote(remote, r.serverTime);
      }
      // Recheck unsent work even when the merge kept our exact local copy.
      setReady({ queue, rev: r?.rev });
    };
    const stop = w.onUpdate(read);
    read();
    const unConn = convex.subscribeToConnectionState((s) => setOnline(s.isWebSocketConnected));
    return () => { dead = true; stop(); unConn(); setPeers([]); };
  }, [id, active, queue]);

  const publish = useCallback(async (json) => {
    if (queue.sent === json) return true;
    try {
      let doc = JSON.parse(json);
      if (json.length > BIG) {
        if (!queue.sent && !(await convex.query(api.projects.get, { id }))) {
          await convex.mutation(api.projects.save, { id, doc: { id, name: doc.name, updatedAt: 0 }, ...claimArg(id) });
        }
        doc = await externalize(doc, id);
      }
      try {
        await convex.mutation(api.projects.save, { id, doc, ...claimArg(id) });
      } catch (error) {
        // A backend older than this client rejects the claim field. Save without it.
        if (!String(error?.message).includes("claim")) throw error;
        await convex.mutation(api.projects.save, { id, doc });
      }
      if (ref.current.project?.id === id) {
        queue.sent = json;
        setStatus((s) => (s === "error" ? "live" : s));
      }
      return true;
    } catch {
      if (ref.current.project?.id === id) setStatus("error");
      return false;
    }
  }, [id, queue]);

  // Send the latest state on a bounded interval even during continuous input.
  const flush = useCallback(() => {
    clearTimeout(queue.timer);
    queue.timer = null;
    const json = queue.pending;
    queue.pending = "";
    if (json) void publish(json);
  }, [queue, publish]);
  useEffect(() => {
    if (!active || ready?.queue !== queue) return;
    const json = canon(sharedDoc(project));
    queue.pending = json === queue.sent ? "" : json;
    if (queue.pending && !queue.timer) queue.timer = setTimeout(flush, BATCH_MS);
  }, [project, active, ready, queue, flush]);
  useEffect(() => {
    if (!active) return;
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [active, flush]);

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
        room: id, peerId: me.id, name: ref.current.selfName || g.name || "Guest", color: me.color, taskId: ref.current.viewing || "",
      }).catch(() => {});
    };
    ref.current.beat = beat;
    beat();
    const w = convex.watchQuery(api.presence.list, { room: id });
    const readPeers = () => { try { raw = w.localQueryResult() || []; show(); } catch {} };
    const stop = w.onUpdate(readPeers);
    readPeers();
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
    const saved = await publish(canon(sharedDoc(ref.current.project)));
    return saved ? shareUrl(id) : null;
  }, [id, active, publish]);

  // Send a new name straight away instead of waiting for the next heartbeat.
  useEffect(() => { ref.current.beat?.(); }, [opts.self?.name]);

  const setViewing = useCallback((taskId) => {
    ref.current.viewing = taskId || "";
    ref.current.beat?.();
  }, []);

  const state = !active ? (syncEnabled ? "local" : "off") : !online ? "offline" : status;
  return { status: state, peers, share, setViewing };
}
