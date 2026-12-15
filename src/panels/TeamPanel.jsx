import React from "react";
import { Check } from "lucide-react";
import { toggleTask } from "../model.js";

export default function TeamPanel({ p, patch }) {
  const members = p.members || [];
  const open = p.tasks.filter((t) => t.status !== 2);
  const groups = [...members, { id: "", name: "Unassigned", color: "" }];
  const assign = (t, assignee) =>
    patch({ tasks: p.tasks.map((a) => (a.id === t.id ? { ...a, assignee } : a)) });
  const toggle = (t) => patch({ tasks: p.tasks.map((a) => (a.id === t.id ? toggleTask(a) : a)) });
  if (!members.length)
    return <p className="muted">Add people in project settings to assign tasks.</p>;
  return (
    <div className="team">
      {groups.map((m) => {
        const mine = p.tasks.filter((t) => (t.assignee || "") === m.id);
        const rows = open.filter((t) => (t.assignee || "") === m.id);
        if (!m.id && !rows.length) return null;
        return (
          <section key={m.id || "none"}>
            <header>
              <b style={m.color ? { background: m.color } : undefined}>{m.name.slice(0, 1)}</b>
              <span>{m.name}</span>
              <small>
                {mine.filter((t) => t.status === 2).length}/{mine.length}
              </small>
            </header>
            {rows.map((t) => (
              <div key={t.id} className="row">
                <button className="check" title="Finish" onClick={() => toggle(t)}>
                  <Check />
                </button>
                <span>{t.title}</span>
                <select
                  aria-label={"Assign " + t.title}
                  value={t.assignee || ""}
                  onChange={(e) => assign(t, e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
