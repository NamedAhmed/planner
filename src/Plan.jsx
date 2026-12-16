import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Flag,
  GripVertical,
  Link2,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import "./tasks.css";
import {
  PRIORITIES,
  STATUSES,
  capture,
  moveSection,
  progress,
  reorderSection,
  reorderSteps,
  reorderTask,
  sectionOf,
  sectionsOf,
  taskFraction,
  tasksByStatus,
  toggleTask,
  uid,
} from "./model";

const typing = (el) =>
  el?.closest?.("input,textarea,select,[contenteditable=true]");

export function Ring({ tasks }) {
  const { done, percent } = progress(tasks);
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
          strokeDasharray={percent + " 100"}
          strokeLinecap={done ? "round" : "butt"}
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
    .filter((el) => el.dataset.task !== id)
    .find((el) => {
      const b = el.querySelector(".taskline").getBoundingClientRect();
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
  useEffect(() => () => run.current?.(true), []);

  function begin(e, { id, title }) {
    if (run.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.target.closest(".tick,.chev,input,textarea,select")) return;
    const touch = e.pointerType === "touch";
    const line = e.currentTarget;
    const box = line.closest(".sections");
    const plan = box.closest(".plan");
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
      s.ghost.remove();
      document.body.classList.remove("reordering");
      setDrag(null);
      const to = s.target;
      if (s.outside) {
        if (!cancel) emit("drop");
        emit("dragend");
      } else if (!cancel && to) {
        const destination = to.status == null ? to.section : Number(to.status);
        const obj = reorderTask(live.current.p, id, destination, to.before);
        if (obj) live.current.patch(obj);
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
      const g = document.createElement("div");
      g.className = "task ghost";
      g.style.width = b.width + "px";
      g.append(line.cloneNode(true));
      document.body.append(g);
      s.ghost = g;
      document.body.classList.add("reordering");
      getSelection()?.removeAllRanges();
      navigator.vibrate?.(8);
      setDrag({ id, h: b.height, target: null });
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

const memberId = (m) => (typeof m === "string" ? m : (m?.id ?? m?.name ?? ""));
const memberName = (m) =>
  typeof m === "string" ? m : (m?.name ?? m?.id ?? "");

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
      <input
        className="addstep"
        aria-label="Add a step"
        placeholder="+ Add a step"
        onKeyDown={(e) => {
          const v = e.target.value.trim();
          if (e.key === "Enter" && v && !e.nativeEvent.isComposing) {
            change({ steps: [...steps, { id: uid(), title: v, done: false }] });
            e.target.value = "";
          }
        }}
      />
    </div>
  );
}

function Links({ t, change }) {
  const links = t.links || [];
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const add = () => {
    const u = url.trim();
    if (!u) return;
    change({ links: [...links, { id: uid(), url: u, title: title.trim() }] });
    setUrl("");
    setTitle("");
  };
  const onKey = (e) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
  };
  const href = (u) => (/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : "https://" + u);
  return (
    <div className="links">
      {links.map((l) => (
        <div className="linkrow" key={l.id}>
          <Link2 />
          <a href={href(l.url)} target="_blank" rel="noreferrer noopener">
            {l.title || l.url}
          </a>
          <button
            className="ghost"
            title={"Remove link " + (l.title || l.url)}
            onClick={() =>
              change({ links: links.filter((a) => a.id !== l.id) })
            }
          >
            <X />
          </button>
        </div>
      ))}
      <div className="linkadd">
        <input
          aria-label="Link URL"
          placeholder="+ Link URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={onKey}
        />
        {url.trim() && (
          <input
            aria-label="Link title"
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={onKey}
          />
        )}
      </div>
    </div>
  );
}

function Details({ t, members, change, remove, close }) {
  const note = useRef(null);
  useEffect(() => {
    const el = note.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [t.description]);
  const who = t.assignee || "";
  const known = members.some((m) => memberId(m) === who);
  return (
    <div
      className="details"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.target.closest("input,textarea")) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <textarea
        ref={note}
        aria-label={"Description of " + t.title}
        placeholder="Description (markdown)"
        rows={2}
        value={t.description || ""}
        onChange={(e) => change({ description: e.target.value }, "note")}
      />
      <Steps t={t} change={change} />
      <Links t={t} change={change} />
      <div className="detailfoot">
        <select
          className="taskstatus"
          aria-label={"Status of " + t.title}
          value={t.status}
          onChange={(e) => change({ status: Number(e.target.value) })}
        >
          {STATUSES.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        {members.length > 0 && (
          <label className="assign" title="Assignee">
            <User />
            <select
              aria-label="Assignee"
              value={who}
              onChange={(e) => change({ assignee: e.target.value })}
            >
              <option value="">Unassigned</option>
              {!known && who && <option value={who}>{who}</option>}
              {members.map((m) => (
                <option key={memberId(m)} value={memberId(m)}>
                  {memberName(m)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className={"prio" + (t.priority ? " set" : "")}
          data-level={t.priority || 0}
          title={
            "Priority: " + PRIORITIES[t.priority || 0] + " (click to change)"
          }
          onClick={() => change({ priority: ((t.priority || 0) + 1) % 4 })}
        >
          <Flag />
          {t.priority > 0 && PRIORITIES[t.priority]}
        </button>
        <div className="spacer" />
        <button className="ghost" title={"Delete " + t.title} onClick={remove}>
          <Trash2 />
          Delete
        </button>
      </div>
    </div>
  );
}

function TaskTick({ t, change }) {
  const timer = useRef();
  const held = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  const done = t.status === 2;
  const active = t.status === 1;
  return (
    <button
      className={"tick" + (done ? " done" : active ? " active" : "")}
      aria-pressed={active ? "mixed" : done}
      aria-description="Hold to toggle In progress"
      title={(done ? "Reopen " : "Complete ") + t.title}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        held.current = false;
        timer.current = setTimeout(() => {
          held.current = true;
          change(toggleTask(t, 1));
        }, 450);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerLeave={cancel}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onClick={(e) => {
        if (!held.current || !e.detail) change(toggleTask(t));
      }}
    >
      {done && <Check />}
    </button>
  );
}

function Row({
  t,
  p,
  members,
  patch,
  open,
  setOpen,
  drag,
  begin,
  watchers,
  byStatus,
}) {
  const change = (obj, key) =>
    patch(
      { tasks: p.tasks.map((a) => (a.id === t.id ? { ...a, ...obj } : a)) },
      key && key + t.id,
    );
  return (
    <div
      className={
        "task" +
        (t.status === 2 ? " complete" : "") +
        (drag?.id === t.id && drag.target ? " lifted" : "")
      }
      data-task={t.id}
    >
      <div className="taskline" onPointerDown={(e) => begin(e, t)}>
        <TaskTick t={t} change={change} />
        {watchers?.length > 0 && (
          <span
            className="watchers"
            title={watchers.map((w) => w.name).join(", ") + " viewing"}
          >
            {watchers.slice(0, 3).map((w) => (
              <i key={w.id} style={{ background: w.color }} />
            ))}
          </span>
        )}
        <div className="tasktext">
          <InPlace
            className="tasktitle"
            label={t.title}
            value={t.title}
            save={(title) => change({ title })}
          />
          {byStatus && <span className="partlabel">{sectionOf(t)}</span>}
        </div>
        {t.steps?.length > 0 && (
          <span
            className="meter"
            title={
              t.steps.filter((x) => x.done).length +
              " of " +
              t.steps.length +
              " steps"
            }
          >
            <i style={{ "--w": Math.round(100 * taskFraction(t)) + "%" }} />
            <b>
              {t.steps.filter((x) => x.done).length}/{t.steps.length}
            </b>
          </span>
        )}
        {t.priority > 0 && (
          <Flag
            className="prioflag"
            data-level={t.priority}
            aria-label={PRIORITIES[t.priority] + " priority"}
          />
        )}
        <button
          className="chev"
          title={"Details for " + t.title}
          aria-expanded={open}
          onClick={() => setOpen(open ? "" : t.id)}
        >
          <ChevronDown />
        </button>
      </div>
      {open && (
        <Details
          t={t}
          members={members}
          change={change}
          close={() => setOpen("")}
          remove={() => {
            setOpen("");
            patch({ tasks: p.tasks.filter((a) => a.id !== t.id) });
          }}
        />
      )}
    </div>
  );
}

function Section({
  name,
  status,
  rows,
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
}) {
  const byStatus = status != null;
  const { total, percent } = progress(rows);
  const members = p.members || [];
  const slot = drag?.target?.section === name ? drag.target : null;
  function drop(e) {
    e.preventDefault();
    e.stopPropagation();
    const section = e.dataTransfer.getData("planner/section");
    if (section && section !== name) patch(reorderSection(p, section, name));
  }
  return (
    <section
      className="section"
      data-section={name}
      data-status={status}
      onDragOver={byStatus ? undefined : (e) => e.preventDefault()}
      onDrop={byStatus ? undefined : drop}
    >
      {byStatus ? (
        <header>
          <span className="sectionname">{name}</span>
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
            label={"section " + name}
            value={name}
            save={(v) => {
              if (sectionsOf(p).includes(v))
                return say("That section already exists.");
              patch(moveSection(p, name, v));
            }}
          />
          <div className="bar">
            <i style={{ width: percent + "%" }} />
          </div>
          <span className="pct">{percent}%</span>
          {!total && (
            <button
              className="ghost"
              title={"Remove section " + name}
              onClick={() => patch(moveSection(p, name, ""))}
            >
              <X />
            </button>
          )}
        </header>
      )}
      {rows.map((t) => (
        <React.Fragment key={t.id}>
          {slot?.before === t.id && (
            <div className="dropslot" style={{ height: drag.h }} />
          )}
          <Row
            t={t}
            byStatus={byStatus}
            p={p}
            members={members}
            patch={patch}
            open={open === t.id}
            setOpen={setOpen}
            drag={drag}
            begin={begin}
            watchers={peers?.filter((x) => x.taskId === t.id)}
          />
        </React.Fragment>
      ))}
      {slot && !slot.before && (
        <div className="dropslot" style={{ height: drag.h }} />
      )}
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
        <button className="addbutton" onClick={() => add({ name, seed: "" })}>
          <Plus />
          Add task
        </button>
      )}
    </section>
  );
}

function SectionInput({ p, patch, say, placeholder = "+ Section" }) {
  return (
    <input
      className="newsection"
      aria-label="New section"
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
        if (!fresh.length) return say("That section already exists.");
        patch({ sections: [...current, ...fresh] });
        e.target.value = "";
      }}
    />
  );
}

export default function Plan({ p, patch, say, quick, peers, setViewing }) {
  const [open, setOpen] = useState("");
  useEffect(() => {
    setViewing?.(open);
  }, [open]);
  const partDraft = useState(null); // { name, seed }
  const statusDraft = useState(null);
  const [byStatus, setByStatus] = useState(false);
  const [adding, add] = byStatus ? statusDraft : partDraft;
  const [last, remember] = useState({});
  const sections = sectionsOf(p);
  const fallback = sections.includes(last[p.id]) ? last[p.id] : sections[0];
  const groups = byStatus ? tasksByStatus(p.tasks) : null;
  const { drag, begin } = useTaskDrag(p, patch);
  const keep = (name) => remember((m) => ({ ...m, [p.id]: name }));
  const live = useRef();
  live.current = { fallback: byStatus ? STATUSES[0] : fallback };

  // Other buttons focus `quick`; make that open the add box of the last-used section.
  useEffect(() => {
    if (!quick) return;
    quick.current = {
      focus: () =>
        live.current.fallback && add({ name: live.current.fallback, seed: "" }),
    };
    return () => {
      quick.current = null;
    };
  }, [quick, add]);

  // Type anywhere: a printable key outside a field opens the add box.
  useEffect(() => {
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
  }, [add]);

  return (
    <>
      <div className="planview" role="group" aria-label="Group tasks by">
        {["Parts", "Status"].map((label, i) => (
          <button
            key={label}
            aria-pressed={byStatus === Boolean(i)}
            onClick={() => setByStatus(Boolean(i))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={"sections" + (byStatus ? " bystatus" : "")}>
        {(byStatus ? STATUSES : sections).map((name, i) => (
          <Section
            key={(byStatus ? "status:" : "part:") + name}
            status={byStatus ? i : undefined}
            rows={
              byStatus
                ? groups[i]
                : p.tasks.filter((t) => sectionOf(t) === name)
            }
            fallback={fallback}
            {...{ name, p, patch, say, open, setOpen, drag, begin, peers }}
            adding={adding?.name === name ? adding : null}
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
            <p>Type section names, separated by commas.</p>
            <SectionInput {...{ p, patch, say }} placeholder="Section names" />
          </div>
        )}
      </div>
    </>
  );
}
