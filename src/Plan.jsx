import { Confirm } from "./panels/Confirm.jsx";
import { useContentSpace, placeContent, CursorLayer, EditorsTag } from "./sync/live.jsx";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useIsPresent,
} from "motion/react";
import { animate } from "motion";
import {
  Check,
  ChevronRight,
  Flag,
  GripVertical,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import { Avatar, Avatars } from "./Avatar";
import { mime, prepareDrop, readDrag } from "./panels/drop";
import { safeURL } from "./panels/urls";
import IssueChip from "./panels/IssueChip.jsx";
import { applyIssue } from "./panels/issues.js";
import "./tasks.css";
import {
  STATUSES,
  capture,
  moveSection,
  progress,
  reorderSection,
  reorderSteps,
  reorderTask,
  sectionOf,
  sectionsOf,
  statusOf,
  tasksByStatus,
  toggleTask,
  uid,
} from "./model";

const typing = (el) =>
  el?.closest?.("input,textarea,select,[contenteditable=true]");

import { calm, fade, leave, move, pop, size, snap, tap, useReduced } from "./motion";
// Controls inside a card do their own thing; everything else on the card opens it.
const OWN = "button,a,input,textarea,select,label,.details,.peoplemenu";

export function Ring({ tasks }) {
  const { completed, doing, percent } = progress(tasks);
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" />
        <circle
          className="arc"
          cx="60"
          cy="60"
          r="52"
          pathLength="100"
          strokeDasharray={completed + " 100"}
        />
        <circle
          className="arc doing"
          cx="60"
          cy="60"
          r="52"
          pathLength="100"
          strokeDasharray={doing + " 100"}
          strokeDashoffset={-completed}
        />
      </svg>
      <span>
        <strong className="overall" aria-live="polite">
          {percent}%
        </strong>
      </span>
    </div>
  );
}

function Bar({ stats }) {
  return (
    <span className="bar" aria-hidden="true">
      <i style={{ width: stats.completed + "%" }} />
      <i className="doing" style={{ width: stats.doing + "%" }} />
    </span>
  );
}

/** Section and position under a point, or null when it is outside the plan. */
function locate(box, x, y, id) {
  const r = box.getBoundingClientRect();
  if (
    x < r.left - 24 ||
    x > r.right + 24 ||
    y < r.top - 24 ||
    y > r.bottom + 24
  )
    return null;
  let best = null,
    gap = Infinity;
  for (const el of box.querySelectorAll("[data-section]")) {
    const b = el.getBoundingClientRect();
    const d = Math.hypot(
      Math.max(b.left - x, 0, x - b.right),
      Math.max(b.top - y, 0, y - b.bottom),
    );
    if (d < gap) [best, gap] = [el, d];
  }
  if (!best) return null;
  const next = [...best.querySelectorAll("[data-task]")]
    .filter((el) => el.dataset.task !== id && !el.closest(".donelist"))
    .find((el) => {
      const b = (el.querySelector(".taskline") || el).getBoundingClientRect();
      return y < b.top + b.height / 2;
    });
  return {
    section: best.dataset.section,
    status: best.dataset.status,
    before: next?.dataset.task || null,
  };
}

/**
 * Pointer-event reordering. A mouse drags after a few pixels; a finger drags
 * after a short press, so scrolling still works. A floating copy follows the
 * pointer while a gap shows where the task will land.
 */
function useTaskDrag(p, patch) {
  const live = useRef();
  live.current = { p, patch };
  const [drag, setDrag] = useState(null);
  const run = useRef(null);
  const landing = useRef(null);
  useEffect(() => () => run.current?.(true), []);

  // After the drop commits, the floating copy settles onto the card's new spot.
  useLayoutEffect(() => {
    const l = landing.current;
    if (!drag?.landing || !l) return;
    landing.current = null;
    const done = () => {
      l.ghost.remove();
      setDrag((d) => (d?.landing && d.id === drag.id ? null : d));
    };
    const el = l.box.isConnected
      ? l.box.querySelector(`[data-task="${CSS.escape(drag.id)}"]`)
      : null;
    const r = el?.getBoundingClientRect();
    if (!r || calm() || r.bottom < 0 || r.top > innerHeight) return done();
    l.ghost.classList.add("settling");
    animate(
      l.ghost,
      { transform: `translate3d(${r.left}px, ${r.top}px, 0)` },
      snap,
    ).then(done, done);
  }, [drag]);

  function begin(e, { id, title }) {
    if (run.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (!e.currentTarget.contains(e.target) || e.target.closest(OWN)) return;
    const touch = e.pointerType === "touch";
    const line = e.currentTarget;
    const box = line.closest(".sections");
    const plan = box.closest("[data-panel]");
    const payload = { kind: "task", id, title };
    const s = { x: e.clientX, y: e.clientY, ghost: null, target: null, raf: 0 };
    const emit = (name) =>
      window.dispatchEvent(
        new CustomEvent("planner:" + name, {
          detail: { payload, x: s.px, y: s.py },
        }),
      );
    const stop = (cancel) => {
      clearTimeout(s.timer);
      cancelAnimationFrame(s.raf);
      for (const [n, f, o] of events) window.removeEventListener(n, f, o);
      run.current = null;
      if (!s.ghost) return;
      document.body.classList.remove("reordering");
      const to = s.target;
      if (s.outside) {
        s.ghost.remove();
        setDrag(null);
        if (!cancel) emit("drop");
        emit("dragend");
      } else {
        if (!cancel && to) {
          const destination =
            to.status == null ? to.section : Number(to.status);
          const obj = reorderTask(live.current.p, id, destination, to.before);
          if (obj) live.current.patch(obj);
        }
        landing.current = { ghost: s.ghost, box };
        setDrag({ id, landing: true });
      }
      // Only suppress the release click, including a delayed touch click.
      const eat = (ev) => {
        window.removeEventListener("click", eat, true);
        if (ev.detail && Math.hypot(ev.clientX - s.px, ev.clientY - s.py) < 4)
          ev.stopPropagation();
      };
      window.addEventListener("click", eat, true);
      setTimeout(() => window.removeEventListener("click", eat, true), 300);
    };
    const place = () => {
      s.ghost.style.transform = `translate3d(${s.px - s.dx}px, ${s.py - s.dy}px, 0)`;
      const r = plan.getBoundingClientRect();
      const outside =
        s.px < r.left || s.px > r.right || s.py < r.top || s.py > r.bottom;
      if (outside) emit("dragmove");
      else if (s.outside) emit("dragend");
      s.outside = outside;
      const to = outside ? null : locate(box, s.px, s.py, id);
      const was = s.target;
      if (to?.section !== was?.section || to?.before !== was?.before) {
        s.target = to;
        setDrag((d) => d && { ...d, target: to });
      }
    };
    const scroll = () => {
      // A card lifted near an edge shouldn't scroll until the pointer really heads there.
      if (!s.free && Math.hypot(s.px - s.x, s.py - s.y) < 40) {
        s.raf = requestAnimationFrame(scroll);
        return;
      }
      s.free = true;
      const own = box.scrollHeight > box.clientHeight + 1;
      const r = own
        ? box.getBoundingClientRect()
        : { top: 0, bottom: innerHeight };
      const edge = 56;
      const dy =
        s.py < r.top + edge
          ? -(r.top + edge - s.py)
          : s.py > r.bottom - edge
            ? s.py - (r.bottom - edge)
            : 0;
      const step = Math.max(-16, Math.min(16, dy / 3));
      if (step && !s.outside) {
        if (own) box.scrollTop += step;
        else scrollBy(0, step);
        place();
      }
      s.raf = requestAnimationFrame(scroll);
    };
    const lift = () => {
      clearTimeout(s.timer);
      const b = line.getBoundingClientRect();
      s.dx = s.px - b.left;
      s.dy = s.py - b.top;
      // A copy of the card without its open details or unset hover tools.
      const g = line.cloneNode(true);
      g.removeAttribute("style");
      g.removeAttribute("data-task");
      g.classList.add("ghost");
      g.classList.remove("open");
      for (const n of g.querySelectorAll(".details,.rev")) n.remove();
      g.style.width = b.width + "px";
      g.style.transformOrigin = `${s.dx}px ${s.dy}px`;
      document.body.append(g);
      s.ghost = g;
      document.body.classList.add("reordering");
      getSelection()?.removeAllRanges();
      navigator.vibrate?.(8);
      setDrag({ id, h: g.offsetHeight, target: null });
      place();
      s.raf = requestAnimationFrame(scroll);
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      s.px = ev.clientX;
      s.py = ev.clientY;
      if (s.ghost) {
        ev.preventDefault();
        return place();
      }
      const far = Math.hypot(s.px - s.x, s.py - s.y);
      if (touch)
        far > 8 && stop(true); // the finger is scrolling
      else if (far > 5) lift();
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (s.ghost && (s.px !== ev.clientX || s.py !== ev.clientY)) move(ev);
      stop(false);
    };
    const cancel = (ev) => ev.pointerId === e.pointerId && stop(true);
    const key = (ev) => ev.key === "Escape" && stop(true);
    const block = (ev) => s.ghost && ev.cancelable && ev.preventDefault();
    const menu = (ev) => touch && ev.preventDefault();
    const events = [
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", cancel],
      ["blur", stop],
      ["keydown", key],
      ["touchmove", block, { passive: false }],
      ["contextmenu", menu],
    ];
    for (const [n, f, o] of events) window.addEventListener(n, f, o);
    s.px = s.x;
    s.py = s.y;
    run.current = stop;
    if (touch) s.timer = setTimeout(lift, 380);
  }
  return { drag, begin };
}

/** Click to edit text in place. Enter or blur saves, Escape cancels. */
function InPlace({ value, save, label, className = "", placeholder }) {
  const [editing, edit] = useState(false);
  if (!editing)
    return (
      <button
        className={"inplace " + className}
        title={"Rename " + label}
        onClick={() => edit(true)}
      >
        {value || <span className="placeholder">{placeholder}</span>}
      </button>
    );
  const done = (e) => {
    const v = e.target.value.trim();
    edit(false);
    if (v && v !== value) save(v);
  };
  return (
    <input
      className={"inplace editing " + className}
      aria-label={label}
      defaultValue={value}
      autoFocus
      onFocus={(e) => e.target.select()}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.target.blur();
        if (e.key === "Escape") {
          e.stopPropagation();
          e.target.value = value;
          e.target.blur();
        }
      }}
    />
  );
}

const memberId = (m) =>
  typeof m === "string" ? m : (m?.id ?? m?.email ?? m?.name ?? "");
const memberName = (m) =>
  typeof m === "string" ? m : m?.name || m?.email || m?.id || "";

/** Drag a step by its grip; the list reorders live and saves on release. */
function Steps({ t, change }) {
  const steps = t.steps || [];
  const [order, setOrder] = useState(null);
  const shown = order || steps;
  function grab(e, id) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const list = e.currentTarget.closest(".steplist");
    let cur = steps;
    setOrder(cur);
    const move = (ev) => {
      const rows = [...list.querySelectorAll("[data-step]")].filter(
        (el) => el.dataset.step !== id,
      );
      const next = rows.find((el) => {
        const r = el.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      const out = reorderSteps(cur, id, next?.dataset.step || null);
      if (out.some((x, i) => x !== cur[i])) setOrder((cur = out));
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      document.body.classList.remove("reordering");
      if (cur.some((x, i) => x !== steps[i])) change({ steps: cur });
      setOrder(null);
    };
    document.body.classList.add("reordering");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  const set = (id, obj) =>
    change({ steps: steps.map((a) => (a.id === id ? { ...a, ...obj } : a)) });
  return (
    <div className="steplist">
      {shown.map((s) => (
        <div className="step" data-step={s.id} key={s.id}>
          <span
            className="grip"
            title="Drag to reorder"
            onPointerDown={(e) => grab(e, s.id)}
          >
            <GripVertical />
          </span>
          <button
            className={"tick small" + (s.done ? " done" : "")}
            aria-pressed={s.done}
            title={(s.done ? "Reopen step " : "Finish step ") + s.title}
            onClick={() => set(s.id, { done: !s.done })}
          >
            {s.done && <Check />}
          </button>
          <InPlace
            className={"steptitle" + (s.done ? " struck" : "")}
            label={"step " + s.title}
            value={s.title}
            save={(title) => set(s.id, { title })}
          />
          <button
            className="ghost"
            title={"Remove step " + s.title}
            onClick={() =>
              change({ steps: steps.filter((a) => a.id !== s.id) })
            }
          >
            <X />
          </button>
        </div>
      ))}
      <div className="stepactions">
        <input
          className="addstep"
          aria-label="Add a step"
          placeholder="+ Add a step"
          onKeyDown={(e) => {
            const v = e.target.value.trim();
            if (e.key === "Enter" && v && !e.nativeEvent.isComposing) {
              change({
                steps: [...steps, { id: uid(), title: v, done: false }],
              });
              e.target.value = "";
            }
          }}
        />
      </div>
    </div>
  );
}

const assignedIds = (t) =>
  Array.isArray(t.assignees) ? t.assignees : t.assignee ? [t.assignee] : [];
const findMember = (members, id) =>
  members.find((m) => memberId(m) === id || m.email === id);

/** Compact people menu. Fixed to the viewport, flips above when there's no room below. */
function PeopleMenu({ anchor, members, chosen, toggle, clear, close }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [pos, setPos] = useState(null);
  const box = useRef(null);
  const field = useRef(null);
  const search = members.length > 5;
  const shown = members.filter((m) =>
    (memberName(m) + " " + (m.email || ""))
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  const count = shown.length + (q ? 0 : 1);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const w = box.current.offsetWidth;
    const h = box.current.offsetHeight;
    const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    const below = innerHeight - r.bottom - 8;
    const top =
      below >= h || below >= r.top - 8
        ? r.bottom + 4
        : Math.max(8, r.top - h - 4);
    setPos({ left, top, maxHeight: Math.max(160, innerHeight - 16) });
  }, [anchor, q]);
  useEffect(() => {
    (search ? field.current : box.current)?.focus({ preventScroll: true });
    const away = (e) => {
      if (!box.current?.contains(e.target) && !anchor.contains(e.target))
        close(false);
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, []);
  useEffect(() => {
    box.current
      ?.querySelector('[data-on="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [at]);
  function pick(i) {
    if (!q && i === 0) return clear();
    const m = shown[q ? i : i - 1];
    if (m) toggle(memberId(m));
  }
  function key(e) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAt((i) => (i + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(Math.min(at, count - 1));
    } else if (e.key === "Tab") {
      e.preventDefault();
      close(true);
    }
  }
  const row = (key, on, active, onClick, children) => (
    <button
      key={key}
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      data-on={active}
      className="peoplerow"
      tabIndex={-1}
      onClick={onClick}
    >
      {children}
      {on && <Check className="mark" />}
    </button>
  );
  return createPortal(
    <motion.div
      ref={box}
      className="peoplemenu"
      role="menu"
      aria-label="Assign"
      tabIndex={-1}
      style={{
        ...(pos || { left: 0, top: 0, visibility: "hidden" }),
        transformOrigin: pos && pos.top < anchor.getBoundingClientRect().top ? "bottom left" : "top left",
      }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={snap}
      onKeyDown={key}
    >
      {search && (
        <input
          ref={field}
          className="peoplesearch"
          aria-label="Find a person"
          placeholder="Find…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
          }}
        />
      )}
      <div className="peoplelist">
        {!q &&
          row("none", !chosen.length, at === 0, clear, (
            <>
              <span className="noone">
                <User />
              </span>
              <span>Unassigned</span>
            </>
          ))}
        {shown.map((m, i) => {
          const idx = q ? i : i + 1;
          return row(
            memberId(m),
            chosen.includes(memberId(m)),
            at === idx,
            () => toggle(memberId(m)),
            <>
              <Avatar member={m} size={20} />
              <span>{memberName(m)}</span>
            </>,
          );
        })}
        {!shown.length && (
          <div className="peoplenone">
            {q ? "No match" : "Share the project to add people."}
          </div>
        )}
      </div>
    </motion.div>,
    document.body,
  );
}

/** Assignee trigger on the card: avatars when assigned, otherwise a person icon. */
function Assign({ t, members, change, className = "" }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const ids = assignedIds(t);
  const people = ids.map((id) => findMember(members, id) || id);
  const set = (list) => {
    const known = list.filter(Boolean);
    change({ assignees: known, assignee: known[0] || "" });
  };
  const chosen = ids.map((id) => {
    const m = findMember(members, id);
    return m ? memberId(m) : id;
  });
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={"assign " + className}
        aria-haspopup="menu"
        aria-expanded={open}
        title={
          ids.length
            ? "Assigned to " + people.map(memberName).join(", ")
            : "Assign task"
        }
        onClick={() => setOpen(!open)}
      >
        {people.length ? (
          <Avatars members={people} max={2} size={18} />
        ) : (
          <User />
        )}
      </button>
      {open && (
        <PeopleMenu
          anchor={btn.current}
          members={members}
          chosen={chosen}
          clear={() => {
            set([]);
            setOpen(false);
          }}
          toggle={(id) =>
            set(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])
          }
          close={(refocus) => {
            setOpen(false);
            if (refocus) btn.current?.focus();
          }}
        />
      )}
    </>
  );
}

const PRIORITY_NAMES = ["", "Low", "Medium", "High"];
const NONE = [];

/** Priority flag. Coloured when set; cycles none, low, medium, high. */
function Prio({ t, change, className = "prio" }) {
  const level = t.priority || 0;
  return (
    <button
      type="button"
      className={className}
      data-level={level}
      title={
        (level ? PRIORITY_NAMES[level] + " priority" : "No priority") +
        " (click to change)"
      }
      onClick={() => change({ priority: (level + 1) % 4 })}
    >
      <Flag />
    </button>
  );
}

function Details({ t, change, close }) {
  return (
    <motion.div
      className="details" data-live-field={"task:" + t.id}
      initial={{ height: 0, opacity: 0 }}
      animate={{
        height: "auto",
        opacity: 1,
        transition: { height: size, opacity: fade },
      }}
      exit={{
        height: 0,
        opacity: 0,
        transition: { height: { ...size, visualDuration: 0.22 }, opacity: leave },
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <Steps t={t} change={change} />
    </motion.div>
  );
}

function TaskTick({ t, change }) {
  const done = t.status === 2;
  const active = t.status === 1;
  return (
    <motion.button
      className={"tick" + (done ? " done" : active ? " active" : "")}
      aria-pressed={active ? "mixed" : done}
      title={(done ? "Reopen " : active ? "Complete " : "Start ") + t.title}
      whileTap={{ scale: 0.86 }}
      transition={snap}
      onClick={() => change(toggleTask(t))}
    >
      <AnimatePresence initial={false}>
        {done && (
          <motion.span
            key="mark"
            className="tickmark"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0, transition: leave }}
            transition={pop}
          >
            <Check />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/**
 * The card title: opens the card when closed, renames when open. Double-click renames.
 * A span, not a button, so a long title wraps under the right-hand icons instead of
 * keeping a narrow column beside them.
 */
function TaskTitle({ t, open, toggle, save }) {
  const [editing, edit] = useState(false);
  if (editing)
    return (
      // flow-root: the field takes the width left beside the icons instead of dropping below them.
      <span className="titleedit">
      <input
        className="inplace editing tasktitle" data-live-field={"task:" + t.id}
        aria-label={t.title}
        defaultValue={t.title}
        autoFocus
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const v = e.target.value.trim();
          edit(false);
          if (v && v !== t.title) save(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.target.blur();
          if (e.key === "Escape") {
            e.stopPropagation();
            e.target.value = t.title;
            e.target.blur();
          }
        }}
      />
      </span>
    );
  const act = () => (open ? edit(true) : toggle());
  return (
    <span
      role="button"
      tabIndex={0}
      className="inplace tasktitle"
      aria-expanded={open}
      title={open ? "Rename " + t.title : undefined}
      onClick={act}
      onDoubleClick={() => edit(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          act();
        }
      }}
    >
      {t.title}
    </span>
  );
}

/** The card shell: motion, drag and click-to-open. Cheap to re-render while dragging. */
function Row({
  ref,
  t,
  p,
  part,
  members,
  patch,
  open,
  setOpen,
  drag,
  begin,
  watchers,
  fresh,
}) {
  const present = useIsPresent();
  const moving = drag?.id === t.id;
  return (
    <motion.div
      ref={ref}
      className={
        "task" +
        (t.status === 2 ? " complete" : "") +
        (open ? " open" : "") +
        (moving && drag.target ? " lifted" : "") +
        (moving && drag.landing ? " landing" : "")
      }
      data-task={present ? t.id : undefined}
      layout={moving ? false : "position"}
      layoutId={moving ? undefined : t.id}
      initial={fresh ? { opacity: 0, scale: 0.96, y: -4 } : false}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit="gone"
      variants={{
        // `shown`: ids drawn somewhere in this view. One of those is a move, and its new
        // copy flies in with layoutId; anything else (deleted, tucked into Completed) fades down.
        gone: (shown) =>
          shown?.has(t.id)
            ? { opacity: 0, transition: { duration: 0 } }
            : { opacity: 0, scale: 0.97, y: 6, transition: leave },
      }}
      transition={move}
      onPointerDown={(e) => begin(e, t)}
      onClick={(e) => {
        if (!e.currentTarget.contains(e.target) || e.target.closest(OWN))
          return;
        if (e.target.closest(".tasktitle")) return;
        setOpen(open ? "" : t.id);
      }}
    >
      <Card {...{ t, p, part, members, patch, open, setOpen, watchers }} />
    </motion.div>
  );
}

const sameWatchers = (a = [], b = []) =>
  a.length === b.length && a.every((w, i) => w === b[i]);

/**
 * What's inside a card: one line. The title wraps; everything else sits at the right of
 * its first line in fixed slots, so setting a flag or hovering never changes the height.
 * Skips re-rendering unless the task, project or open state changes.
 */
const Card = React.memo(
  function Card({ t, p, part, members, patch, open, setOpen, watchers }) {
    const checked = t.steps?.filter((s) => s.done).length;
    const assigned = assignedIds(t).length > 0;
    const change = (obj, key) =>
      patch(
        { tasks: p.tasks.map((a) => (a.id === t.id ? { ...a, ...obj } : a)) },
        key && key + t.id,
      );
    const remove = () => {
      setOpen("");
      patch({ tasks: p.tasks.filter((a) => a.id !== t.id) });
    };
    return (
      <>
        <div className="taskline">
          <TaskTick t={t} change={change} />
          <div className="tasktext">
            <div className="taskside">
              <EditorsTag field={"task:" + t.id} />
              {part && (
                <span className="taskpart" title={"Part: " + part}>
                  {part}
                </span>
              )}
              <IssueChip issue={t.issue} />
              {t.steps?.length > 0 && (
                <span
                  className="meter"
                  role="img"
                  aria-label={checked + " of " + t.steps.length + " steps done"}
                  title={checked + " of " + t.steps.length + " steps done"}
                >
                  <i style={{ width: (checked / t.steps.length) * 100 + "%" }} />
                </span>
              )}
              {watchers?.length > 0 && (
                <span
                  className="watchers"
                  title={watchers.map(memberName).join(", ") + " viewing"}
                >
                  <Avatars members={watchers} max={3} size={16} />
                </span>
              )}
              <Prio
                t={t}
                change={change}
                className={"prio" + (t.priority > 0 ? "" : " rev")}
              />
              <Assign
                slot
                className={assigned ? "" : "rev"}
                {...{ t, members, change }}
              />
              <button
                type="button"
                className="del rev"
                title={"Delete " + t.title}
                onClick={remove}
              >
                <Trash2 />
              </button>
            </div>
            <TaskTitle
              t={t}
              open={open}
              toggle={() => setOpen(open ? "" : t.id)}
              save={(title) => change({ title })}
            />
          </div>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <Details
              key="details"
              t={t}
              change={change}
              close={() => setOpen("")}
            />
          )}
        </AnimatePresence>
      </>
    );
  },
  (a, b) =>
    a.t === b.t &&
    a.p === b.p &&
    a.part === b.part &&
    a.open === b.open &&
    a.patch === b.patch &&
    a.members === b.members &&
    a.setOpen === b.setOpen &&
    sameWatchers(a.watchers, b.watchers),
);

/**
 * A lane fits its own content and glides to a new height when cards come and go.
 * Small changes (a card's details opening, which already animate) follow directly.
 */
function useFitHeight(outer, inner) {
  useLayoutEffect(() => {
    const o = outer.current,
      i = inner.current;
    let last = null,
      run = null;
    const ro = new ResizeObserver(() => {
      const h = i.offsetHeight;
      if (h === last) return;
      const from = last;
      last = h;
      if (run) {
        run.stop();
        run = null;
      } else if (from == null || calm() || Math.abs(h - from) < 24) return;
      const start = o.style.height ? parseFloat(getComputedStyle(o).height) : from;
      o.style.height = start + "px";
      const a = (run = animate(o, { height: [start + "px", h + "px"] }, size));
      a.then(() => {
        if (run !== a) return;
        run = null;
        o.style.height = "";
      });
    });
    ro.observe(i);
    return () => {
      ro.disconnect();
      run?.stop();
    };
  }, []);
}

// A completed task stays where it was for a moment, so a misclick can be undone with
// another click, then tucks into its part's Completed row. Shared by every Plan view.
const LINGER = 3000;
const lastStatus = new Map();
const lingering = new Map(); // task id -> when it tucks away
function noteStatuses(tasks) {
  const now = Date.now();
  for (const t of tasks) {
    const s = statusOf(t),
      was = lastStatus.get(t.id);
    if (s === 2 && was != null && was !== 2) lingering.set(t.id, now + LINGER);
    else if (s !== 2) lingering.delete(t.id);
    lastStatus.set(t.id, s);
  }
}
const lingers = (id) => (lingering.get(id) || 0) > Date.now();
const tucked = (t) => statusOf(t) === 2 && !lingers(t.id);

/** "Completed (n)": collapsed by default, opens to the finished cards. */
function DoneRow({ count, expanded, toggle }) {
  return (
    <motion.button
      type="button"
      className="donerow"
      aria-expanded={expanded}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={fade}
      whileTap={{ scale: 0.98 }}
      onClick={toggle}
    >
      <motion.span
        className="donechev"
        animate={{ rotate: expanded ? 90 : 0 }}
        transition={snap}
      >
        <ChevronRight />
      </motion.span>
      <span>Completed</span>
      <motion.span
        key={count}
        className="donecount"
        initial={{ scale: 1.35, opacity: 0.4 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={pop}
      >
        {count}
      </motion.span>
    </motion.button>
  );
}

function Section({
  name,
  status,
  rows,
  all = rows,
  done,
  expanded,
  toggleDone,
  partOf,
  fallback,
  p,
  patch,
  say,
  open,
  setOpen,
  remember,
  drag,
  begin,
  adding,
  add,
  peers,
  shown,
  fresh,
}) {
  const byStatus = status != null;
  const stats = progress(all);
  const [asking, ask] = useState(false);
  const lane = useRef(null);
  const body = useRef(null);
  useFitHeight(lane, body);
  const members = p.members || NONE;
  const slot = drag?.target?.section === name ? drag.target : null;
  function drop(e) {
    e.preventDefault();
    e.stopPropagation();
    const section = e.dataTransfer.getData("planner/section");
    if (section && section !== name) patch(reorderSection(p, section, name));
  }
  return (
    <section
      ref={lane}
      className="section"
      data-section={name}
      data-status={status}
      onDragOver={byStatus ? undefined : (e) => e.preventDefault()}
      onDrop={byStatus ? undefined : drop}
    >
      <div className="lanein" ref={body}>
      {byStatus ? (
        <header>
          <span className="sectionname">{name}</span>
          <span className="statuscount">{all.length}</span>
        </header>
      ) : (
        <header
          draggable
          onDragStart={(e) => {
            if (typing(e.target)) return e.preventDefault();
            e.dataTransfer.setData("planner/section", name);
          }}
        >
          <InPlace
            className="sectionname"
            label={"part " + name}
            value={name}
            save={(v) => {
              if (sectionsOf(p).includes(v))
                return say("That part already exists");
              patch(moveSection(p, name, v));
            }}
          />
          <Bar stats={stats} />
          <span className="pct">{stats.percent}%</span>
          {asking ? (
            <Confirm
              label={"Delete " + all.length + (all.length === 1 ? " task?" : " tasks?")}
              cancel={() => ask(false)}
              confirm={() => {
                ask(false);
                const ids = new Set(all.map((t) => t.id));
                patch({
                  sections: sectionsOf(p).filter((x) => x !== name),
                  tasks: p.tasks.filter((t) => !ids.has(t.id)),
                });
              }}
            />
          ) : (
            <button
              className="ghost lanex"
              title={"Remove part " + name}
              aria-label={"Remove part " + name}
              onClick={() => (all.length ? ask(true) : patch(moveSection(p, name, "")))}
            >
              <X />
            </button>
          )}
        </header>
      )}
      <div className="cards">
        <AnimatePresence initial={false} mode="popLayout" custom={shown}>
          {rows.flatMap((t) => [
            slot?.before === t.id && (
              <div
                key="slot"
                className="dropslot"
                style={{ height: drag.h }}
              />
            ),
            <Row
              key={t.id}
              t={t}
              p={p}
              part={partOf?.(t)}
              members={members}
              patch={patch}
              open={open === t.id}
              setOpen={setOpen}
              drag={drag}
              begin={begin}
              fresh={fresh(t.id)}
              watchers={peers?.filter((x) => x.taskId === t.id)}
            />,
          ])}
          {slot && !slot.before && (
            <div key="slot" className="dropslot" style={{ height: drag.h }} />
          )}
        </AnimatePresence>
      </div>
      {adding ? (
        <textarea
          className="addtask"
          rows="1"
          autoFocus
          defaultValue={adding.seed}
          ref={(el) => {
            if (el && !el.dataset.ready) {
              el.dataset.ready = "1";
              el.setSelectionRange(el.value.length, el.value.length);
            }
          }}
          aria-label={"Add a task to " + name}
          placeholder="Add a task…"
          onInput={(e) =>
            (e.target.rows = Math.min(6, e.target.value.split("\n").length))
          }
          onBlur={(e) => {
            const seed = e.target.value;
            add(seed.trim() ? { name, seed } : null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") add(null);
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              const items = capture(
                p,
                e.target.value,
                byStatus ? fallback : name,
              );
              if (!items.length) return;
              if (byStatus) {
                for (const t of items) t.status = status;
              }
              patch({
                tasks: [...p.tasks, ...items],
                sections: [
                  ...new Set([...sectionsOf(p), ...items.map((t) => t.tag)]),
                ],
              });
              remember(items.at(-1).tag);
              e.target.value = "";
              e.target.rows = 1;
            }
          }}
        />
      ) : (
        <motion.button
          className="addbutton"
          whileTap={tap}
          transition={snap}
          onClick={() => add({ name, seed: "" })}
        >
          <Plus />
          Add task
        </motion.button>
      )}
      {done?.length > 0 && (
        <DoneRow count={done.length} expanded={expanded} toggle={toggleDone} />
      )}
      <AnimatePresence initial={false}>
        {expanded && done?.length > 0 && (
          <motion.div
            key="done"
            className="donelist"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { height: size, opacity: fade } }}
            exit={{ height: 0, opacity: 0, transition: { height: size, opacity: leave } }}
          >
            <div className="cards">
              <AnimatePresence initial={false} mode="popLayout" custom={shown}>
                {done.map((t) => (
                  <Row
                    key={t.id}
                    t={t}
                    p={p}
                    members={members}
                    patch={patch}
                    open={open === t.id}
                    setOpen={setOpen}
                    drag={drag}
                    begin={begin}
                    fresh={fresh(t.id)}
                    watchers={peers?.filter((x) => x.taskId === t.id)}
                  />
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </section>
  );
}

function SectionInput({ p, patch, say, placeholder = "Add a part" }) {
  return (
    <input
      className="newsection"
      aria-label="New part"
      placeholder={placeholder}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        const names = e.target.value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!names.length) return;
        const current = sectionsOf(p);
        const fresh = names.filter((n) => !current.includes(n));
        if (!fresh.length) return say("That part already exists");
        patch({ sections: [...current, ...fresh] });
        e.target.value = "";
      }}
    />
  );
}

function useTaskDrops(p, patch, say, setOpen) {
  const root = useRef(null);
  const latest = useRef();
  latest.current = { p, patch, say };
  useEffect(() => {
    const box = root.current;
    let highlighted = null;
    let active = true;
    const accepts = (item) => item?.kind === "file" || item?.kind === "link";
    function target(element) {
      const row = element?.closest("[data-task]");
      return row && box.contains(row) ? row : null;
    }
    function highlight(row) {
      if (row === highlighted) return;
      highlighted?.classList.remove("task-receiving");
      row?.classList.add("task-receiving");
      highlighted = row;
    }
    const clear = () => highlight(null);
    async function attach(row, items) {
      clear();
      if (!row || !items.length || !items.every(accepts)) return;
      const id = row.dataset.task;
      try {
        const links = await Promise.all(
          items.map(async (item) => {
            const url = safeURL(item.url || item.src);
            if (url)
              return { id: uid(), title: item.title || item.name || url, url };
            if (item.kind === "link")
              throw new Error("Enter a valid HTTPS link.");
            const [asset] = await prepareDrop(p.id, "task", [item]);
            return {
              id: uid(),
              title: asset.name,
              url: "planner-file:" + asset.ref,
            };
          }),
        );
        if (!active) return;
        const { p: current, patch } = latest.current;
        if (!current.tasks.some((t) => t.id === id)) return;
        patch({
          tasks: current.tasks.map((t) =>
            t.id !== id
              ? t
              : {
                  ...t,
                  links: [...(t.links || []), ...links],
                },
          ),
        });
        setOpen(id);
      } catch (error) {
        if (active)
          latest.current.say(error.message || "Couldn’t attach this item.");
      }
    }
    function bus({ type, detail: { payload, x, y } }) {
      if (payload?.kind === "issue") {
        const sec = document.elementFromPoint(x, y)?.closest("[data-section]");
        const mine = sec && box.contains(sec) ? sec : null;
        if (type !== "planner:drop") return highlight(mine);
        clear();
        if (mine) {
          const { p: cur, patch, say } = latest.current;
          const part = sectionsOf(cur).includes(mine.dataset.section) ? mine.dataset.section : "";
          applyIssue(cur, patch, say, payload, part);
        }
        return;
      }
      const row = accepts(payload)
        ? target(document.elementFromPoint(x, y))
        : null;
      if (type === "planner:drop") attach(row, [payload]);
      else highlight(row);
    }
    function native(e) {
      const types = Array.from(e.dataTransfer.types);
      if (
        !types.some((type) => [mime, "Files", "text/uri-list"].includes(type))
      )
        return;
      const row = target(e.target);
      highlight(row);
      if (!row) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "drop") {
        try {
          attach(row, readDrag(e.dataTransfer));
        } catch {
          clear();
          latest.current.say("Couldn’t read this item");
        }
      }
    }
    function leave(e) {
      if (!highlighted?.contains(e.relatedTarget)) clear();
    }
    function openTask({ detail: { id } }) {
      const row = box.querySelector(`[data-task="${CSS.escape(id)}"]`);
      if (!row) return;
      setOpen(id);
      requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" }));
    }
    const events = [
      [window, "planner:dragmove", bus],
      [window, "planner:drop", bus],
      [window, "planner:dragend", clear],
      [window, "planner:opentask", openTask],
      [box, "dragover", native],
      [box, "dragleave", leave],
      [box, "drop", native],
      [window, "dragend", clear],
    ];
    for (const [el, type, handler] of events)
      el.addEventListener(type, handler);
    return () => {
      active = false;
      clear();
      for (const [el, type, handler] of events)
        el.removeEventListener(type, handler);
    };
  }, [p.id, setOpen]);
  return root;
}

export default function Plan({ p, patch, say, quick, peers, setViewing, view = "parts", primaryPlan }) {
  const byStatus = view === "status";
  // Parts and Status can both be on screen; only one answers quick add and type-anywhere.
  const primary = primaryPlan == null || primaryPlan === view;
  const [open, setOpen] = useState("");
  const reducedMotion = useReduced();
  const root = useTaskDrops(p, patch, say, setOpen);
  useContentSpace("plan", root);
  useEffect(() => {
    if (primary) setViewing?.(open);
  }, [open, primary]);
  // An open card closes when you click anywhere else, so no details linger. On the click,
  // not the press: closing shifts the layout, and a tap must still land where it was aimed.
  useLayoutEffect(() => {
    if (!open) return;
    const away = (e) => {
      const card = root.current?.querySelector(
        `[data-task="${CSS.escape(open)}"]`,
      );
      if (card?.contains(e.target) || e.target.closest?.(".peoplemenu"))
        return;
      setOpen("");
    };
    window.addEventListener("click", away, true);
    return () => window.removeEventListener("click", away, true);
  }, [open]);
  const [adding, add] = useState(null); // { name, seed }
  const [last, remember] = useState({});
  const sections = sectionsOf(p);
  const fallback = sections.includes(last[p.id]) ? last[p.id] : sections[0];
  const groups = byStatus ? tasksByStatus(p.tasks) : null;
  const { drag, begin } = useTaskDrag(p, patch);
  noteStatuses(p.tasks);
  // Parts: finished cards tuck into each part's Completed row; which rows are open is local.
  const [opened, setOpened] = useState(() => new Set());
  const [, wake] = useState(0);
  const lanes = (byStatus ? STATUSES : sections).map((name, i) => {
    if (byStatus) return { name, rows: groups[i] };
    const all = p.tasks.filter((t) => sectionOf(t) === name);
    const key = p.id + "\n" + name;
    return {
      name,
      all,
      rows: all.filter((t) => !tucked(t)),
      done: all.filter(tucked),
      expanded: opened.has(key),
      toggleDone: () =>
        setOpened((o) => {
          const n = new Set(o);
          n.has(key) ? n.delete(key) : n.add(key);
          return n;
        }),
    };
  });
  // Wake when the next lingering card is due to tuck away. An open card waits until it closes.
  useEffect(() => {
    if (byStatus) return;
    const now = Date.now();
    const due = p.tasks
      .map((t) => lingering.get(t.id))
      .filter((at) => at > now);
    if (!due.length) return;
    const timer = setTimeout(() => {
      const at = Date.now();
      for (const [id, until] of lingering)
        if (until <= at)
          id === open ? lingering.set(id, at + 1200) : lingering.delete(id);
      wake((n) => n + 1);
    }, Math.min(...due) - now + 20);
    return () => clearTimeout(timer);
  });
  // Cards drawn last render: a new one animates in, a known one is a move.
  const shown = new Set(
    lanes.flatMap((l) => [...l.rows, ...(l.expanded ? l.done : [])]).map((t) => t.id),
  );
  const seen = useRef(null);
  const fresh = (id) => seen.current != null && !seen.current.has(id);
  useEffect(() => {
    seen.current = shown;
  });
  // Status cards name their part, when there is more than one.
  const partOf = byStatus && sections.length > 1 ? sectionOf : undefined;
  const keep = (name) => remember((m) => ({ ...m, [p.id]: name }));
  const live = useRef();
  live.current = { fallback: byStatus ? STATUSES[0] : fallback };

  // Other buttons focus `quick`; make that open the add box of the last-used section.
  useEffect(() => {
    if (!quick || !primary) return;
    quick.current = {
      // With no parts yet, start there instead of doing nothing.
      focus: () =>
        live.current.fallback
          ? add({ name: live.current.fallback, seed: "" })
          : document.querySelector(".newsection")?.focus(),
    };
    return () => {
      quick.current = null;
    };
  }, [quick, add, primary]);

  // Type anywhere: a printable key outside a field opens the add box.
  useEffect(() => {
    if (!primary) return;
    function key(e) {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.key.length !== 1 ||
        e.key === " " ||
        !live.current.fallback ||
        typing(e.target) ||
        e.target.closest?.(".sketchpad,.sheetveil,.boardfull") ||
        document.querySelector(".sheetveil,.boardfull")
      )
        return;
      e.preventDefault();
      add((a) =>
        a
          ? { ...a, seed: a.seed + e.key }
          : { name: live.current.fallback, seed: e.key },
      );
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [add, primary]);

  return (
    <MotionConfig reducedMotion={reducedMotion} transition={move}>
      {/* Its own group: card moves never make the Dock re-measure its tabs. */}
      <LayoutGroup id={view} inherit="id">
      <motion.div
        ref={root}
        layoutScroll
        onScroll={e => e.currentTarget.style.setProperty("--live-scroll", e.currentTarget.scrollTop + "px")}
        className={"sections" + (byStatus ? " bystatus" : "")}
      >
        <CursorLayer space="plan" place={placeContent} />
        {lanes.map((lane, i) => (
          <Section
            key={(byStatus ? "status:" : "part:") + lane.name}
            status={byStatus ? i : undefined}
            {...lane}
            partOf={partOf}
            fallback={fallback}
            {...{ p, patch, say, open, setOpen, drag, begin, peers }}
            {...{ shown, fresh }}
            adding={adding?.name === lane.name ? adding : null}
            add={add}
            remember={keep}
          />
        ))}
        {!byStatus && sections.length > 0 && (
          <div className="sectionadd">
            <SectionInput {...{ p, patch, say }} />
          </div>
        )}
        {!byStatus && !sections.length && (
          <div className="starter">
            <h2>What are the parts?</h2>
            <p>Separate them with commas. You can add more later.</p>
            <SectionInput {...{ p, patch, say }} placeholder="Research, Build, Present" />
          </div>
        )}
      </motion.div>
      </LayoutGroup>
    </MotionConfig>
  );
}
