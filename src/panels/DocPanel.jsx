import React, { lazy, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { AssetImage, openAsset } from "./assets.jsx";
import { startDrag } from "./drop.js";
import { safeURL } from "./urls.js";
import { addPage, openTask, pagesOf, removePage } from "./docModel.js";
import { Confirm } from "./Confirm.jsx";
import "./ctrlHeld.js";
import "./doc.css";

export { openTask };

function TaskLabel({ task }) {
  const status = ["Not started", "In progress", "Done"][task.status] || "Not started";
  return <>
    <i className="taskdot" data-status={task.status} role="img" aria-label={status} />
    <span className="refname">{task.title}</span>
  </>;
}

const DocEditor = lazy(() => import("./DocEditor.jsx"));

export default function DocPanel({ p, patch, say }) {
  const pages = pagesOf(p);
  const [naming, name] = useState(false);
  const [removing, ask] = useState(false);
  const page = pages.find((a) => a.id === p.activeDoc) || pages[0];
  return (
    <div className="doc">
      <div className="pagebar">
        {pages.map((a) => (
          <button
            key={a.id}
            className={a.id === page.id ? "on" : ""}
            onClick={() => {
              patch({ activeDoc: a.id });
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
                patch({ ...r.patch, activeDoc: r.page.id });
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
          <Confirm label="Delete this page?" cancel={() => ask(false)} confirm={() => {
            patch({ ...removePage(p, page.id), activeDoc: "home" });
            ask(false);
          }} />
        ) : (
          pages.length > 1 && (
            <button title="Delete page" onClick={() => ask(true)}>
              <Trash2 />
            </button>
          )
        )}
      </div>
      {!!page.attachments?.length && (
        <div className="attachments">
          {page.attachments.map((a) => {
            const task = a.kind === "task" && p.tasks.find((t) => t.id === a.taskId);
            const name = task?.title || a.title || a.name || a.text;
            return (
              <div key={a.id}>
                <button title={name} draggable onDragStart={(e) => startDrag(e, task ? {kind:"task", id:task.id, title:name} : a)}
                  onClick={() => {
                    if (task) openTask(task.id);
                    else if (a.kind === "task") say("Task removed");
                    else if (a.kind === "link" && safeURL(a.url)) window.open(a.url, "_blank", "noopener,noreferrer");
                    else if (a.ref) openAsset(p.id, a, say);
                  }}>
                  {task ? <TaskLabel task={task} /> : a.kind === "image" ? <AssetImage project={p.id} asset={a} /> : <span>{name}</span>}
                </button>
                <button title="Remove attachment" onClick={() => patch({
                  pages: pages.map((b) => b !== page ? b : { ...page, attachments: page.attachments.filter((item) => item !== a) }),
                })}><X /></button>
              </div>
            );
          })}
        </div>
      )}
      <DocEditor key={page.id} p={p} page={page} patch={patch} say={say} />
    </div>
  );
}
