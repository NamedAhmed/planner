import React, { useState } from "react";
import {
  Check,
  CalendarDays,
  UserRound,
  Trash2,
  RotateCcw,
  FolderInput,
  X,
} from "lucide-react";
import { bulkChange, sectionsOf } from "./studioModel";

export function Selection({
  p,
  ids,
  patch,
  finish,
  chooseAll,
  allSelected,
  say,
}) {
  const [mode, set] = useState("");
  const selected = p.tasks.filter((t) => ids.includes(t.id));
  const done = selected.every((t) => t.status === 2);
  function apply(action, value) {
    if (!selected.length) return;
    patch(bulkChange(p, ids, action, value));
    finish();
    say(
      selected.length +
        " " +
        (selected.length === 1 ? "task" : "tasks") +
        " " +
        {
          delete: "deleted",
          move: "moved",
          complete: "completed",
          reopen: "reopened",
          assign: "updated",
          date: "rescheduled",
        }[action],
    );
  }
  return (
    <div className="selection">
      <div className="selectionbar">
        <button onClick={chooseAll}>
          {allSelected ? "Clear" : "Select all"}
        </button>
        <strong>{selected.length} selected</strong>
        <div className="spacer" />
        {selected.length > 0 && (
          <>
            <button
              title={done ? "Reopen selected" : "Complete selected"}
              onClick={() => apply(done ? "reopen" : "complete")}
            >
              {done ? <RotateCcw /> : <Check />}
            </button>
            {[
              [FolderInput, "move", "Move to section"],
              [UserRound, "assign", "Assign selected"],
              [CalendarDays, "date", "Change due date"],
              [Trash2, "delete", "Delete selected"],
            ].map(([Icon, k, title]) => (
              <button
                key={k}
                title={title}
                aria-pressed={k === mode}
                onClick={() => set(k === mode ? "" : k)}
              >
                <Icon />
              </button>
            ))}
          </>
        )}
        <button title="Exit selection" onClick={finish}>
          <X />
        </button>
      </div>
      {selected.length > 0 && mode && (
        <div className="selectionoptions">
          {mode === "move" && (
            <select
              aria-label="Move selected to"
              value=""
              onChange={(e) => apply("move", e.target.value)}
            >
              <option value="" disabled>
                Move to section…
              </option>
              {sectionsOf(p).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
          {mode === "assign" && (
            <select
              aria-label="Assign selected to"
              value="__pick"
              onChange={(e) => apply("assign", e.target.value)}
            >
              <option value="__pick" disabled>
                Choose person…
              </option>
              <option value="">Unassigned</option>
              {p.people.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
          {mode === "date" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                apply("date", e.target.elements.due.value);
              }}
            >
              <input
                required
                type="date"
                name="due"
                aria-label="New due date"
              />
              <button>Apply</button>
              <button type="button" onClick={() => apply("date", "")}>
                Clear dates
              </button>
            </form>
          )}
          {mode === "delete" && (
            <>
              <span>Delete selected tasks?</span>
              <button onClick={() => apply("delete")}>Delete</button>
              <button onClick={() => set("")}>Cancel</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
