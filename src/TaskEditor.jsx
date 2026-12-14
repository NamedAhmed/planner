import React, { useState, useRef } from "react";
import {
  CalendarDays,
  Trash2,
  Plus,
  Check,
  X,
  Copy,
  ExternalLink,
  ClipboardList,
  SlidersHorizontal,
} from "lucide-react";
import { Dialog } from "./StudioShell";
import { sectionsOf, bulkChange } from "./studioModel";
import { stages, day, shift, wouldCycle, uid } from "./plan";
import { safeURL } from "./transfer";

function Checklist({ steps, change, line, type }) {
  function append(text) {
    const rows = text
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!rows.length) return;
    change([
      ...steps,
      ...rows.map((s) => ({ id: uid(), title: s, done: false })),
    ]);
    type("");
  }
  return (
    <div className="tasksteps">
      {steps.map((s) => (
        <div className="formline" key={s.id}>
          <input
            type="checkbox"
            checked={!!s.done}
            aria-label={"Check " + s.title}
            onChange={() =>
              change(
                steps.map((item) =>
                  s === item ? { ...s, done: !s.done } : item,
                ),
              )
            }
          />
          <input
            className={s.done ? "finishedstep" : ""}
            aria-label="Step"
            value={s.title}
            onChange={(e) =>
              change(
                steps.map((item) =>
                  s === item ? { ...s, title: e.target.value } : item,
                ),
              )
            }
          />
          <button
            type="button"
            title={"Remove " + s.title}
            onClick={() => change(steps.filter((item) => item !== s))}
          >
            <X />
          </button>
        </div>
      ))}
      <div className="formline">
        <input
          aria-label="Add step"
          placeholder="Add a step…"
          value={line}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              append(line);
            }
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (!line && text.includes("\n")) {
              e.preventDefault();
              append(text);
            }
          }}
        />
        <button type="button" title="Add step" onClick={() => append(line)}>
          <Plus />
        </button>
      </div>
    </div>
  );
}
export default function TaskEditor({
  p,
  draft: t,
  edit,
  save,
  modal,
  patch,
  close,
  say,
}) {
  const original = useRef(t);
  const [line, type] = useState("");
  const [tab, choose] = useState("Details"),
    [warn, confirm] = useState("");
  const existing = modal === "Edit task",
    steps = t.steps || [],
    done = steps.filter((s) => s.done).length;
  const update = (obj) => edit({ ...t, ...obj });
  function exit() {
    if (line.trim() || JSON.stringify(original.current) !== JSON.stringify(t)) {
      confirm("Discard changes?");
      return;
    }
    close();
  }
  function submit(e) {
    e.preventDefault();
    if (!t.title.trim()) return say("Add a title first.");
    save({
      ...t,
      steps: [
        ...steps.filter((s) => s.title.trim()),
        ...(line.trim()
          ? [{ id: uid(), title: line.trim(), done: false }]
          : []),
      ],
    });
  }
  function schedule(end) {
    update({ start: end && t.start && t.start <= end ? t.start : end, end });
  }
  function duplicate() {
    const next = {
      ...t,
      id: uid(),
      number: Math.max(0, ...p.tasks.map((a) => a.number || 0)) + 1,
      title: t.title.trim() + " (copy)",
      steps: steps.map((s) => ({ ...s, id: uid(), done: false })),
      status: 0,
      previous: undefined,
      source: undefined,
    };
    save(next);
  }
  const origin = safeURL(t.source);
  return (
    <Dialog
      label={modal}
      heading={existing ? "Task" : "New task"}
      close={exit}
      className="taskeditor"
    >
      <form
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
        onSubmit={submit}
        className="stackform"
      >
        <input
          className="edittitle"
          data-focus
          aria-label="Task title"
          placeholder="Task title"
          required
          value={t.title}
          onChange={(e) => update({ title: e.target.value })}
        />
        <div className="segments">
          {[
            ["Details", SlidersHorizontal],
            ["Schedule", CalendarDays],
            ["Steps", ClipboardList],
          ].map(([name, I]) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => choose(name)}
            >
              <I />
              {name}
              {name === "Steps" && steps.length > 0
                ? " " + done + "/" + steps.length
                : ""}
            </button>
          ))}
        </div>
        {tab === "Details" && (
          <>
            <textarea
              rows="3"
              aria-label="Details"
              placeholder="Add a description…"
              value={t.description || ""}
              onChange={(e) => update({ description: e.target.value })}
            />
            <div className="twocol">
              <label>
                Status
                <select
                  aria-label="Status"
                  value={t.status}
                  onChange={(e) =>
                    update({
                      status: +e.target.value,
                      previous: t.status === 2 ? t.previous : t.status,
                    })
                  }
                >
                  {stages.map((name, i) => (
                    <option value={i} key={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Owner
                <select
                  aria-label="Assigned to"
                  value={t.who || ""}
                  onChange={(e) => update({ who: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {[...new Set([...p.people, t.who].filter(Boolean))].map(
                    (n) => (
                      <option key={n}>{n}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Section
                <input
                  list="tasksections"
                  placeholder="General"
                  value={t.tag || ""}
                  onChange={(e) => update({ tag: e.target.value })}
                />
                <datalist id="tasksections">
                  {sectionsOf(p).map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </label>
              <label>
                Priority
                <select
                  aria-label="Priority"
                  value={t.priority || "No priority"}
                  onChange={(e) => update({ priority: e.target.value })}
                >
                  {["No priority", "Urgent", "High", "Medium", "Low"].map(
                    (v) => (
                      <option key={v}>{v}</option>
                    ),
                  )}
                </select>
              </label>
            </div>
            {origin && (
              <a
                href={origin}
                target="_blank"
                rel="noreferrer"
                className="resourceurl"
              >
                Open source issue <ExternalLink />
              </a>
            )}
          </>
        )}
        {tab === "Schedule" && (
          <>
            <div className="twocol">
              <label>
                Start
                <input
                  aria-label="Start"
                  type="date"
                  value={t.start || ""}
                  onChange={(e) => {
                    let start = e.target.value;
                    update({
                      start,
                      end: !start ? "" : t.end >= start ? t.end : start,
                    });
                  }}
                />
              </label>
              <label>
                Due
                <input
                  aria-label="Due"
                  type="date"
                  min={t.start || ""}
                  value={t.end || ""}
                  onChange={(e) => schedule(e.target.value)}
                />
              </label>
            </div>
            <div className="shortcuts">
              {["Today", "Tomorrow", "In 7 days", "Clear"].map((n, i) => (
                <button
                  type="button"
                  key={n}
                  onClick={() =>
                    schedule(i === 3 ? "" : shift(day(), [0, 1, 7][i]))
                  }
                >
                  {n}
                </button>
              ))}
            </div>
            <label>
              Depends on
              <select
                value={t.after || ""}
                onChange={(e) => update({ after: e.target.value })}
              >
                <option value="">Nothing</option>
                {p.tasks
                  .filter((a) => !wouldCycle(p.tasks, t.id, a.id))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        {tab === "Steps" && (
          <Checklist
            line={line}
            type={type}
            steps={steps}
            change={(steps) => update({ steps })}
          />
        )}
        {warn ? (
          <div className="switchline">
            <span>{warn}</span>
            <button type="button" onClick={() => confirm("")}>
              Cancel
            </button>
            <button
              className="danger"
              type="button"
              onClick={() => {
                if (warn === "Delete task?")
                  patch(bulkChange(p, [t.id], "delete"));
                close();
              }}
            >
              {warn === "Delete task?" ? "Delete" : "Discard"}
            </button>
          </div>
        ) : (
          <div className="formline">
            {existing && (
              <>
                <button
                  type="button"
                  title="Delete task"
                  onClick={() => confirm("Delete task?")}
                >
                  <Trash2 />
                </button>
                <button
                  type="button"
                  title="Duplicate task"
                  disabled={!t.title.trim()}
                  onClick={duplicate}
                >
                  <Copy />
                </button>
              </>
            )}
            <div className="spacer" />
            <button type="button" onClick={exit}>
              Cancel
            </button>
            <button className="primary">
              <Check />
              Save
            </button>
          </div>
        )}
      </form>
    </Dialog>
  );
}
