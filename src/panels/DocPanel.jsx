import React, { useState } from "react";
import { ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { doneLine, ideaLine } from "../model.js";
import { addPage, pageLineToTask, pagesOf, removePage, setPageText } from "./docModel.js";

const heading = /^\s*(#{1,3})\s/;

export default function DocPanel({ p, patch, say }) {
  const pages = pagesOf(p);
  const [pick, choose] = useState(pages[0].id);
  const [naming, name] = useState(false);
  const [removing, ask] = useState(false);
  const page = pages.find((a) => a.id === pick) || pages[0];
  const lines = page.text.split("\n");

  function findTask(title, reveal) {
    const t = p.tasks.find((a) => a.title.toLowerCase() === title.trim().toLowerCase());
    if (t && reveal) {
      const el = document.querySelector(`[data-task="${t.id}"]`);
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      el?.classList.add("flash");
      setTimeout(() => el?.classList.remove("flash"), 1200);
    }
    return t;
  }
  function toTask(index) {
    const { section, ...fields } = pageLineToTask(p, page.id, index) || {};
    if (!section) return;
    patch(fields);
    say("Added to " + section);
  }

  return (
    <div className="doc">
      <div className="pagebar">
        {pages.map((a) => (
          <button
            key={a.id}
            className={a.id === page.id ? "on" : ""}
            onClick={() => {
              choose(a.id);
              ask(false);
            }}
          >
            {a.name}
          </button>
        ))}
        {naming ? (
          <input
            autoFocus
            aria-label="Page title"
            placeholder="Page title"
            onBlur={(e) => {
              if (e.target.value.trim()) {
                const r = addPage(p, e.target.value);
                patch(r.patch);
                choose(r.page.id);
              }
              name(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.target.blur();
              if (e.key === "Escape") {
                e.target.value = "";
                e.target.blur();
              }
            }}
          />
        ) : (
          <button title="New page" onClick={() => name(true)}>
            <Plus />
          </button>
        )}
        <div className="spacer" />
        {removing ? (
          <>
            <small>Delete this page?</small>
            <button onClick={() => ask(false)}>Cancel</button>
            <button
              onClick={() => {
                patch(removePage(p, page.id));
                choose("home");
                ask(false);
              }}
            >
              Delete
            </button>
          </>
        ) : (
          pages.length > 1 && (
            <button title="Delete page" onClick={() => ask(true)}>
              <Trash2 />
            </button>
          )
        )}
      </div>
      <div className="notes">
        <div className="notebody">
          <div className="notemirror" aria-hidden="true">
            {lines.map((line, i) => {
              const idea = ideaLine.exec(line);
              const done = !idea && doneLine.exec(line);
              const task = done && findTask(done[1]);
              const h = heading.exec(line);
              return (
                <div
                  key={i}
                  className={idea ? "idea" : done ? "converted" : h ? "h" + h[1].length : undefined}
                >
                  {line || "​"}
                  {idea && (
                    <button
                      tabIndex={-1}
                      className="totask"
                      title={"Make task: " + idea[1]}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toTask(i)}
                    >
                      <ArrowRight />
                      task
                    </button>
                  )}
                  {task && (
                    <button
                      tabIndex={-1}
                      className="totask linked"
                      title={"Show task in " + (task.tag || "General")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => findTask(done[1], true)}
                    >
                      <Check />
                      {task.tag || "General"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <textarea
            aria-label="Project notes"
            spellCheck
            placeholder="Write here. # heading, - idea"
            value={page.text}
            onChange={(e) => patch(setPageText(p, page.id, e.target.value))}
          />
        </div>
      </div>
    </div>
  );
}
