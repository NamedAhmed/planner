// Live cursors and "who's editing" over Supabase Realtime Broadcast.
// Nothing here is stored: one broadcast channel per shared project, ~10 messages
// a second per person at most, and only while the pointer moves. Document data
// keeps syncing through Convex.
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { supabase } from "../auth.jsx";

const RATE = 100; // ms between cursor messages
const STALE = 3000; // a cursor disappears after this long without an update
const EDIT_BEAT = 4000; // "still editing" heartbeat
const EDIT_STALE = 10000;

const Send = createContext(null);
const Cursors = createContext({});
const Edits = createContext({});

const without = (map, id) => {
  if (!(id in map)) return map;
  const next = { ...map };
  delete next[id];
  return next;
};

/**
 * Wrap a project view. `me`: { id, name, color }. Inactive (unshared, or Realtime
 * unavailable) means nothing is sent and nothing is shown.
 */
export function LiveProvider({ id, active, me, children }) {
  const [cursors, setCursors] = useState({});
  const [edits, setEdits] = useState({});
  const self = useRef(me);
  self.current = me;
  const channel = useRef(null);
  const out = useRef({ pending: null, timer: null, field: null });

  const send = useMemo(() => {
    const post = (event, payload) => {
      if (document.hidden && event !== "leave") return;
      const m = self.current;
      channel.current?.send({ type: "broadcast", event, payload: { id: m.id, name: m.name, color: m.color, ...payload } });
    };
    const flush = () => {
      const o = out.current;
      o.timer = null;
      if (!o.pending) return;
      post("cursor", o.pending);
      o.pending = null;
      o.timer = setTimeout(flush, RATE);
    };
    return {
      post,
      move(space, x, y) {
        const o = out.current;
        o.pending = { space, x, y };
        if (!o.timer) flush();
      },
      away(space) {
        const o = out.current;
        if (o.pending?.space === space) o.pending = null;
        post("away", { space });
      },
      edit(field) {
        if (out.current.field === field) return;
        out.current.field = field;
        post("edit", { field });
      },
    };
  }, []);

  useEffect(() => {
    if (!active || !id) return;
    let dead = false, client = null, ch = null;
    supabase().then(sb => {
      if (!sb || dead) return;
      client = sb;
      ch = sb.channel("planner-live:" + id, { config: { broadcast: { self: false } } });
      ch.on("broadcast", { event: "cursor" }, ({ payload: m }) => {
        if (typeof m?.id === "string") setCursors(c => ({ ...c, [m.id]: { ...m, t: Date.now() } }));
      });
      ch.on("broadcast", { event: "away" }, ({ payload: m }) => {
        setCursors(c => c[m?.id]?.space === m?.space ? without(c, m.id) : c);
      });
      ch.on("broadcast", { event: "edit" }, ({ payload: m }) => {
        if (typeof m?.id !== "string") return;
        setEdits(e => m.field ? { ...e, [m.id]: { ...m, t: Date.now() } } : without(e, m.id));
      });
      ch.on("broadcast", { event: "leave" }, ({ payload: m }) => {
        setCursors(c => without(c, m?.id));
        setEdits(e => without(e, m?.id));
      });
      ch.subscribe(status => {
        if (dead) return;
        if (status === "SUBSCRIBED") {
          channel.current = ch;
          // Tell newcomers what we're editing right away.
          if (out.current.field) send.post("edit", { field: out.current.field });
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          channel.current = null;
        }
      });
    });
    const prune = setInterval(() => {
      const now = Date.now();
      setCursors(c => {
        const keep = Object.entries(c).filter(([, x]) => x.t > now - STALE);
        return keep.length === Object.keys(c).length ? c : Object.fromEntries(keep);
      });
      setEdits(e => {
        const keep = Object.entries(e).filter(([, x]) => x.t > now - EDIT_STALE);
        return keep.length === Object.keys(e).length ? e : Object.fromEntries(keep);
      });
    }, 250);
    const beat = setInterval(() => {
      if (out.current.field) send.post("edit", { field: out.current.field });
    }, EDIT_BEAT);
    const leave = () => {
      out.current.pending = null;
      send.post("leave", {});
    };
    const hidden = () => {
      if (document.hidden) leave();
      else if (out.current.field) send.post("edit", { field: out.current.field });
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      dead = true;
      leave();
      clearInterval(prune);
      clearInterval(beat);
      clearTimeout(out.current.timer);
      out.current = { pending: null, timer: null, field: null };
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hidden);
      channel.current = null;
      if (ch) client.removeChannel(ch);
      setCursors({});
      setEdits({});
    };
  }, [id, active, send]);

  // Editing follows focus: any field inside [data-live-field] counts.
  useEffect(() => {
    if (!active) return;
    const fieldOf = el => el?.closest?.("[data-live-field]")?.dataset.liveField || null;
    const focus = e => send.edit(fieldOf(e.target));
    const blur = e => send.edit(fieldOf(e.relatedTarget));
    send.edit(fieldOf(document.activeElement));
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", blur);
    return () => {
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", blur);
      send.edit(null);
    };
  }, [active, send]);

  return (
    <Send.Provider value={active ? send : null}>
      <Cursors.Provider value={cursors}>
        <Edits.Provider value={edits}>{children}</Edits.Provider>
      </Cursors.Provider>
    </Send.Provider>
  );
}

/**
 * Broadcast the pointer over `ref` in `space`. `toWorld(event, rect)` turns a
 * pointer event into this space's coordinates (board units, or content-relative).
 */
export function useCursorSpace(space, ref, toWorld) {
  const send = useContext(Send);
  const convert = useRef(toWorld);
  convert.current = toWorld;
  useEffect(() => {
    const el = ref.current;
    if (!send || !el || !space) return;
    const move = e => {
      const at = convert.current(e, el.getBoundingClientRect());
      if (at) send.move(space, at.x, at.y);
    };
    const leave = () => send.away(space);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      leave();
    };
  }, [send, space, ref]);
}

// Vertical offsets belong to the content. The plan scrolls internally,
// whereas the doc body moves inside its own scroll container.
export function useContentSpace(space, ref) {
  useCursorSpace(space, ref, (e, rect) => ({
    x: (e.clientX - rect.left) / rect.width,
    y: e.clientY - rect.top + ref.current.scrollTop,
  }));
}

export const placeContent = (x, y) => ({ x: (x * 100) + "%", y });

/** People editing `field` right now (excluding you). */
export function useEditors(field) {
  const edits = useContext(Edits);
  return useMemo(() => Object.values(edits).filter(x => x.field === field), [edits, field]);
}

const glide = { type: "tween", ease: "linear", duration: RATE / 1000 };

/**
 * Peers' cursors in `space`. `place(x, y)` turns stored coordinates into pixels
 * inside this layer, or null when off screen. Re-renders on its own, so the
 * panel underneath doesn't redraw for every message.
 */
export function CursorLayer({ space, place }) {
  const cursors = useContext(Cursors);
  const list = Object.values(cursors).filter(c => c.space === space);
  if (!list.length) return null;
  return (
    <div className="livecursors" aria-hidden="true">
      <AnimatePresence>
        {list.map(c => {
          const at = place(c.x, c.y);
          if (!at) return null;
          const position = typeof at.x === "string" ? { left: at.x, y: at.y } : at;
          return (
            <motion.div key={c.id} className="livecursor" style={{ "--who": c.color || "var(--accent)" }}
              initial={{ opacity: 0, ...position }} animate={{ opacity: 1, ...position }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ left: glide, x: glide, y: glide, opacity: { duration: 0.15 } }}>
              <svg width="16" height="18" viewBox="0 0 16 18">
                <path d="M1.5 1.5 L1.5 14 L5 10.6 L7.6 16.4 L10 15.3 L7.5 9.6 L12.5 9.6 Z" />
              </svg>
              <span>{c.name || "Guest"}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/** Small name tags for people editing `field`. */
export function EditorsTag({ field, className = "" }) {
  const editors = useEditors(field);
  if (!editors.length) return null;
  return (
    <span className={"livetag " + className} title={editors.map(x => x.name).join(", ") + " editing"}>
      {editors.slice(0, 2).map(x => (
        <span key={x.id} style={{ "--who": x.color || "var(--accent)" }}>{x.name || "Guest"}</span>
      ))}
    </span>
  );
}

/** Keep a layer's `place` function in step with a changing view without re-subscribing. */
export function useLatest(value) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}
