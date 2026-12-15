import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Trash2, X } from "lucide-react";
import {
  capture,
  moveSection,
  parseLines,
  progress,
  reorderSection,
  reorderTask,
  route,
  sectionOf,
  sectionsOf,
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
function locate(x, y, id) {
  const box = document.querySelector(".sections");
  if (!box) return null;
  const r = box.getBoundingClientRect();
  if (x < r.left - 24 || x > r.right + 24 || y < r.top - 24 || y > r.bottom + 24)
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
  return { section: best.dataset.section, before: next?.dataset.task || null };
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

  function begin(e, id) {
    if (run.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.target.closest(".tick,.chev,input,textarea,select")) return;
    const touch = e.pointerType === "touch";
    const line = e.currentTarget;
    const s = { x: e.clientX, y: e.clientY, ghost: null, target: null, raf: 0 };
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
      if (!cancel && to) {
        const obj = reorderTask(live.current.p, id, to.section, to.before);
        if (obj) live.current.patch(obj);
      }
      // The release can land on a title; don't let that open the rename box.
      const eat = (ev) => {
        if (!ev.target.closest?.(".sections")) return;
        ev.stopPropagation();
        window.removeEventListener("click", eat, true);
      };
      window.addEventListener("click", eat, true);
      setTimeout(() => window.removeEventListener("click", eat, true), 300);
    };
    const place = () => {
      s.ghost.style.transform = `translate3d(${s.px - s.dx}px, ${s.py - s.dy}px, 0)`;
      const to = locate(s.px, s.py, id);
      const was = s.target;
      if (to?.section !== was?.section || to?.before !== was?.before) {
        s.target = to;
        setDrag((d) => d && { ...d, target: to });
      }
    };
    const scroll = () => {
      const box = document.querySelector(".sections");
      const own = box && box.scrollHeight > box.clientHeight + 1;
      const r = own ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      const edge = 56;
      const dy =
        s.py < r.top + edge
          ? -(r.top + edge - s.py)
          : s.py > r.bottom - edge
            ? s.py - (r.bottom - edge)
            : 0;
      const step = Math.max(-16, Math.min(16, dy / 3));
      if (step) {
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
      s.target = locate(s.px, s.py, id);
      setDrag({ id, h: b.height, target: s.target });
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
      if (touch) far > 8 && stop(true); // the finger is scrolling
      else if (far > 5) lift();
    };
    const up = (ev) => ev.pointerId === e.pointerId && stop(false);
    const cancel = (ev) => ev.pointerId === e.pointerId && stop(true);
    const key = (ev) => ev.key === "Escape" && stop(true);
    const block = (ev) => s.ghost && ev.cancelable && ev.preventDefault();
    const menu = (ev) => touch && ev.preventDefault();
    const events = [
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", cancel],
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

function Details({ t, change, remove, close }) {
  const steps = t.steps || [];
  return (
    <div
      className="details"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <textarea
        aria-label={"Note for " + t.title}
        placeholder="Add a note…"
        rows={Math.min(5, (t.description || "").split("\n").length)}
        value={t.description || ""}
        onChange={(e) => change({ description: e.target.value }, "note")}
      />
      {steps.map((s) => (
        <div className="step" key={s.id}>
          <button
            className={"tick small" + (s.done ? " done" : "")}
            aria-pressed={s.done}
            title={(s.done ? "Reopen step " : "Finish step ") + s.title}
            onClick={() =>
              change({
                steps: steps.map((a) =>
                  a.id === s.id ? { ...a, done: !a.done } : a,
                ),
              })
            }
          >
            {s.done && <Check />}
          </button>
          <span className={s.done ? "struck" : ""}>{s.title}</span>
          <button
            className="ghost"
            title={"Remove step " + s.title}
            onClick={() => change({ steps: steps.filter((a) => a !== s) })}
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
          if (e.key === "Enter" && v) {
            change({ steps: [...steps, { id: uid(), title: v, done: false }] });
            e.target.value = "";
          }
        }}
      />
      <div className="detailfoot">
        <div className="spacer" />
        <button className="ghost" title={"Delete " + t.title} onClick={remove}>
          <Trash2 />
          Delete
        </button>
      </div>
    </div>
  );
}

function Row({ t, p, patch, open, setOpen, drag, begin }) {
  const steps = t.steps || [];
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
      <div className="taskline" onPointerDown={(e) => begin(e, t.id)}>
        <button
          className={"tick" + (t.status === 2 ? " done" : "")}
          aria-pressed={t.status === 2}
          title={(t.status === 2 ? "Reopen " : "Complete ") + t.title}
          onClick={() => change(toggleTask(t))}
        >
          {t.status === 2 && <Check />}
        </button>
        <InPlace
          className="tasktitle"
          label={t.title}
          value={t.title}
          save={(title) => change({ title })}
        />
        {steps.length > 0 && (
          <small className="meta">
            {steps.filter((s) => s.done).length}/{steps.length}
          </small>
        )}
        <button
          className={"chev" + (t.description ? " hasnote" : "")}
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

function Section({ name, p, patch, say, open, setOpen, remember, drag, begin }) {
  const rows = p.tasks.filter((t) => sectionOf(t) === name);
  const { done, total, percent } = progress(rows);
  const slot = drag?.target?.section === name ? drag.target : null;
  const [adding, add] = useState(false);
  const [pulse, setPulse] = useState(false);
  const last = useRef(percent);
  useEffect(() => {
    const was = last.current;
    last.current = percent;
    if (percent === 100 && was < 100 && total) {
      setPulse(true);
      const timer = setTimeout(() => setPulse(false), 1400);
      return () => {
        clearTimeout(timer);
        setPulse(false);
      };
    }
  }, [percent, total]);
  function drop(e) {
    e.preventDefault();
    e.stopPropagation();
    const section = e.dataTransfer.getData("planner/section");
    if (section && section !== name) patch(reorderSection(p, section, name));
  }
  return (
    <section
      className={"section" + (pulse ? " pulse" : "") + (percent === 100 && total ? " full" : "")}
      data-section={name}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => drop(e)}
    >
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
        <small className="count">
          {done}/{total}
        </small>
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
      {rows.map((t) => (
        <React.Fragment key={t.id}>
          {slot?.before === t.id && <div className="dropslot" style={{ height: drag.h }} />}
          <Row
            t={t}
            p={p}
            patch={patch}
            open={open === t.id}
            setOpen={setOpen}
            drag={drag}
            begin={begin}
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
          aria-label={"Add a task to " + name}
          placeholder={"Add to " + name + "…"}
          onInput={(e) =>
            (e.target.rows = Math.min(6, e.target.value.split("\n").length))
          }
          onBlur={(e) => !e.target.value.trim() && add(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") add(false);
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              const items = parseLines(e.target.value).map((t) => ({
                ...t,
                id: uid(),
                tag: name,
              }));
              if (!items.length) return;
              patch({ tasks: [...p.tasks, ...items] });
              remember(name);
              e.target.value = "";
              e.target.rows = 1;
            }
          }}
        />
      ) : (
        <button className="addbutton" onClick={() => add(true)}>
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

export default function Plan({ p, patch, say, quick }) {
  const [open, setOpen] = useState("");
  const [text, type] = useState("");
  const [last, remember] = useState({});
  const sections = sectionsOf(p);
  const fallback = sections.includes(last[p.id]) ? last[p.id] : sections[0];
  const target = text.trim()
    ? route(text.split("\n")[0], sections, fallback).section
    : fallback || "General";
  const { drag, begin } = useTaskDrag(p, patch);
  const keep = (name) => remember((m) => ({ ...m, [p.id]: name }));

  // Type anywhere: a printable key outside a field starts a quick-add.
  useEffect(() => {
    function key(e) {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.key.length !== 1 ||
        e.key === " " ||
        typing(e.target) ||
        e.target.closest?.(".sketchpad,.sheetveil,.boardfull") ||
        document.querySelector(".sheetveil,.boardfull")
      )
        return;
      e.preventDefault();
      type((v) => v + e.key);
      quick.current?.focus();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  function submit() {
    const items = capture(p, text, fallback);
    if (!items.length) return;
    patch({
      tasks: [...p.tasks, ...items],
      sections: [...new Set([...sections, ...items.map((t) => t.tag)])],
    });
    keep(items.at(-1).tag);
    type("");
    say(
      items.length === 1
        ? "Added to " + items[0].tag
        : items.length + " tasks added",
    );
  }

  return (
    <>
      <div className="quick">
        <Plus />
        <textarea
          ref={quick}
          rows="1"
          name="quick"
          aria-label="Quick add"
          placeholder={
            sections.length
              ? "Add a task… or “" + (sections[1] || sections[0]) + ": …”"
              : "Add a task…"
          }
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              type("");
              e.target.blur();
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {text.trim() && <span className="target">→ {target}</span>}
      </div>
      <div className="sections">
        {sections.map((name) => (
          <Section
            key={name}
            {...{ name, p, patch, say, open, setOpen, drag, begin }}
            remember={keep}
          />
        ))}
        {sections.length > 0 && (
          <div className="sectionadd">
            <SectionInput {...{ p, patch, say }} />
          </div>
        )}
        {!sections.length && (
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
