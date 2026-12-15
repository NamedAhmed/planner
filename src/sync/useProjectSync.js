import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase, syncEnabled } from "./client.js";
import { mergeProjects } from "./merge.js";
import { getGuest, shareUrl, isUuid } from "./join.js";

const DEBOUNCE = 600;

/**
 * useProjectSync(project, onRemote, opts)
 *  - project: current doc (null/undefined = off). Only syncs once share() was called or the
 *    project was opened via a link (opts.active = true) or row already exists remotely.
 *  - onRemote(merged): called with the merged doc when a remote change changes local state.
 * Returns { status: "off"|"local"|"connecting"|"live"|"offline"|"error", peers, share, setViewing }.
 * Project ids must be uuids (model.uid is crypto.randomUUID).
 */
export function useProjectSync(project, onRemote, opts = {}) {
  const [shared, setShared] = useState(!!opts.active);
  const [status, setStatus] = useState(syncEnabled ? "local" : "off");
  const [peers, setPeers] = useState([]);
  const [synced, setSynced] = useState(0);
  const id = project?.id;
  const me = useMemo(() => getGuest(), []);
  const ref = useRef({ project, onRemote, chan: null, lastSent: "", viewing: "" });
  ref.current.project = project;
  ref.current.onRemote = onRemote;

  useEffect(() => { setShared(!!opts.active); }, [id, opts.active]);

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

  // channel: broadcast + presence. Initial/catch-up state comes from get_project.
  useEffect(() => {
    if (!syncEnabled || !shared || !isUuid(id)) return;
    let dead = false;
    setStatus("connecting");
    ref.current.rev = null;
    const chan = supabase.channel(`p:${id}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    ref.current.chan = chan;
    chan
      .on("broadcast", { event: "doc" }, ({ payload }) => payload && merge(payload))
      .on("presence", { event: "sync" }, () => {
        const st = chan.presenceState();
        setPeers(Object.values(st).flat().filter((x) => x.id !== me.id)
          .map(({ id, name, color, taskId }) => ({ id, name, color, taskId })));
      })
      .subscribe(async (s) => {
        if (dead) return;
        if (s === "SUBSCRIBED") {
          setStatus("live");
          await chan.track({ ...me, taskId: ref.current.viewing || "" });
          const { data } = await supabase.rpc("get_project", { p_id: id });
          if (dead) return;
          ref.current.rev = data?.rev ?? 0;
          if (data?.data) merge(data.data);
          setSynced((n) => n + 1); // push local edits made before we knew the rev
        } else if (s === "CLOSED") setStatus("offline");
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") setStatus("error");
      });
    return () => { dead = true; ref.current.chan = null; supabase.removeChannel(chan); setPeers([]); };
  }, [id, shared, me, merge]);

  // publish: instant broadcast, debounced put_project (retries after merging on conflict)
  useEffect(() => {
    if (!syncEnabled || !shared || !isUuid(id) || !project) return;
    const json = JSON.stringify(project);
    if (json === ref.current.lastSent) return;
    ref.current.chan?.send({ type: "broadcast", event: "doc", payload: JSON.parse(json) }).catch?.(() => {});
    if (ref.current.rev == null) return; // channel not ready; the catch-up above re-runs this
    const t = setTimeout(async () => {
      let doc = JSON.parse(json);
      for (let i = 0; i < 4; i++) {
        const { data, error } = await supabase.rpc("put_project", { p_id: id, p_data: doc, p_rev: ref.current.rev });
        if (error || !data) { setStatus("error"); return; }
        ref.current.rev = data.rev;
        if (data.ok) {
          ref.current.lastSent = JSON.stringify(doc);
          setStatus((s) => (s === "error" ? "live" : s));
          return;
        }
        doc = mergeProjects(doc, { ...data.data, id });
        const merged = JSON.stringify(doc);
        if (merged !== JSON.stringify(ref.current.project)) ref.current.onRemote?.(doc);
      }
    }, DEBOUNCE);
    return () => clearTimeout(t);
  }, [project, id, shared, synced]);

  const share = useCallback(() => {
    if (!syncEnabled || !isUuid(id)) return null;
    setShared(true);
    return shareUrl(id);
  }, [id]);

  const setViewing = useCallback((taskId) => {
    ref.current.viewing = taskId || "";
    ref.current.chan?.track({ ...me, taskId: taskId || "" });
  }, [me]);

  return { status, peers, share, setViewing };
}
