import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Trash2, X } from "lucide-react";
import {
  capture,
  day,
  moveSection,
  parseLines,
  pretty,
  progress,
  reorderSection,
  reorderTask,
  route,
  sectionOf,
  sectionsOf,
  starters,
  toggleTask,
  uid,
} from "./model";

const typing = (el) =>
  el?.closest?.("input,textarea,select,[contenteditable=true]");

export function Ring({ tasks }) {
  const { done, total, percent } = progress(tasks);
  return (
    <div className="ring" title={done + " of " + total + " done"}>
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
        <small>
          {done}/{total}
        </small>
      </span>
    </div>
  );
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
        <label>
          Due
          <input
            type="date"
            aria-label={"Due date for " + t.title}
            value={t.end || ""}
            onChange={(e) => change({ end: e.target.value })}
          />
        </label>
        <div className="spacer" />
        <button className="ghost" title={"Delete " + t.title} onClick={remove}>
          <Trash2 />
          Delete
        </button>
      </div>
    </div>
  );
}

function Row({ t, p, patch, open, setOpen }) {
  const steps = t.steps || [];
  const change = (obj, key) =>
    patch(
      { tasks: p.tasks.map((a) => (a.id === t.id ? { ...a, ...obj } : a)) },
      key && key + t.id,
    );
  return (
    <div
      className={"task" + (t.status === 2 ? " complete" : "")}
      draggable
      onDragStart={(e) => {
        if (typing(e.target)) return e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.setData("planner/task", t.id);
      }}
      data-task={t.id}
    >
      <div className="taskline">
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
        {t.end && t.status !== 2 && (
          <small className={"meta" + (t.end < day() ? " late" : "")}>
            {t.end === day() ? "Today" : pretty(t.end)}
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

function Section({ name, p, patch, say, open, setOpen, remember }) {
  const rows = p.tasks.filter((t) => sectionOf(t) === name);
  const { done, total, percent } = progress(rows);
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
  function drop(e, before) {
    e.preventDefault();
    e.stopPropagation();
    const task = e.dataTransfer.getData("planner/task");
    const section = e.dataTransfer.getData("planner/section");
    if (task) {
      const obj = reorderTask(p, task, name, before);
      if (obj) patch(obj);
    } else if (section && section !== name)
      patch(reorderSection(p, section, name));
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
        <div key={t.id} onDrop={(e) => drop(e, t.id)}>
          <Row
            t={t}
            p={p}
            patch={patch}
            open={open === t.id}
            setOpen={setOpen}
          />
        </div>
      ))}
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
        e.target.closest?.(".sketchpad,.popover,.boardfull") ||
        document.querySelector(".popover,.boardfull,.railmenu")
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
            {...{ name, p, patch, say, open, setOpen }}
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
            <p>Pick a starting set or type your own, separated by commas.</p>
            <div className="chips">
              {Object.entries(starters).map(([label, names]) => (
                <button
                  key={label}
                  title={names.join(", ")}
                  onClick={() => patch({ sections: names })}
                >
                  {label}
                </button>
              ))}
            </div>
            <SectionInput
              {...{ p, patch, say }}
              placeholder="Research, Demos, Art…"
            />
          </div>
        )}
      </div>
    </>
  );
}
