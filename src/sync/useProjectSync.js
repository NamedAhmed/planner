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
      ref.current.lastSent = JSON.stringify(merged); // don't echo back what we just received
      ref.current.onRemote?.(merged);
    }
  }, []);

  // channel: row changes, broadcast, presence
  useEffect(() => {
    if (!syncEnabled || !shared || !isUuid(id)) return;
    let dead = false;
    setStatus("connecting");
    const chan = supabase.channel(`p:${id}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    ref.current.chan = chan;
    chan
      .on("postgres_changes", { event: "*", schema: "public", table: "projects", filter: `id=eq.${id}` },
        (e) => e.new?.data && merge(e.new.data))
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
          // catch up on anything missed while disconnected
          const { data } = await supabase.from("projects").select("data").eq("id", id).maybeSingle();
          if (!dead && data?.data) merge(data.data);
        } else if (s === "CLOSED") setStatus("offline");
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") setStatus("error");
      });
    return () => { dead = true; ref.current.chan = null; supabase.removeChannel(chan); setPeers([]); };
  }, [id, shared, me, merge]);

  // publish (debounced upsert + instant broadcast)
  useEffect(() => {
    if (!syncEnabled || !shared || !isUuid(id) || !project) return;
    const json = JSON.stringify(project);
    if (json === ref.current.lastSent) return;
    const t = setTimeout(async () => {
      const { error } = await supabase.from("projects").upsert({ id, data: JSON.parse(json) });
      if (error) setStatus("error");
      else { ref.current.lastSent = json; setStatus((s) => (s === "error" ? "live" : s)); }
    }, DEBOUNCE);
    ref.current.chan?.send({ type: "broadcast", event: "doc", payload: JSON.parse(json) }).catch?.(() => {});
    return () => clearTimeout(t);
  }, [project, id, shared]);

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
