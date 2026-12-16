import React, { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, Plus, Trash2, X } from "lucide-react";
import { AssetImage, openAsset } from "./assets.jsx";
import { startDrag } from "./drop.js";
import { safeURL } from "./urls.js";
import { doneLine, ideaLine, sectionOf } from "../model.js";
import { addPage, livePage, pageLineToTask, pagesOf, removePage, setPageText } from "./docModel.js";

const heading = /^\s*(#{1,3})\s/;

// The standalone panels also run against the earlier plan during rollout.
const Avatar = import.meta.glob("../Avatar.jsx", { eager: true })["../Avatar.jsx"]?.Avatar;

export function openTask(id) {
  window.dispatchEvent(new CustomEvent("planner:opentask", { detail: { id } }));
  if (!Avatar) {
    const row = document.querySelector(`[data-task="${CSS.escape(id)}"]`);
    row?.querySelector(".chev[aria-expanded=false]")?.click();
    row?.scrollIntoView({ block: "nearest" });
  }
}

export function TaskLabel({ task, members, inline = false, converted = false }) {
  const member = task.assignee && members?.find((m) => m.id === task.assignee);
  const status = ["Not started", "In progress", "Done"][task.status] || "Not started";
  return <>
    <span className="refmark">
      {inline && <span aria-hidden="true">{converted ? "\u2713 " : "[["}</span>}
      <i className="taskdot" data-status={task.status} role="img" aria-label={status} />
    </span>
    {converted ? task.title : <span className="refname">{task.title}</span>}
    {!converted && <span className="refmark">
      {inline && <span aria-hidden="true">]]</span>}
      {member && (Avatar ? <Avatar member={member} size={inline ? 13 : 19} />
        : <i className="initial" style={{ backgroundColor: member.color }} title={member.name}>{member.name?.[0]}</i>)}
    </span>}
  </>;
}

export default function DocPanel({ p, patch, say }) {
  const pages = pagesOf(p);
  const [naming, name] = useState(false);
  const [removing, ask] = useState(false);
  const page = livePage(pages.find((a) => a.id === p.activeDoc) || pages[0], p.tasks);
  const lines = page.text.split("\n");
  const editor = useRef(), picker = useRef(), caret = useRef();
  const [query, setQuery] = useState(null);
  const [selected, select] = useState(0);
  const matches = query ? p.tasks.filter((t) =>
    (t.title + " " + sectionOf(t)).toLowerCase().includes(query.value.toLowerCase())) : [];
  const active = Math.min(selected, matches.length - 1);
  useLayoutEffect(() => {
    if (caret.current != null) {
      editor.current.focus();
      editor.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
    picker.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, query]);
  function edit(el) {
    const end = el.selectionStart;
    const match = /((?:^|(?<=\s))@[^@\n]*|\[\[[^\]\n]*)$/.exec(el.value.slice(0, end));
    if (match) {
      const token = match[1];
      const line = el.value.slice(0, end).split("\n").length - 1;
      const mirror = el.previousElementSibling;
      const row = mirror.children[Math.min(line, mirror.children.length - 1)];
      const above = row.offsetTop - el.parentElement.scrollTop > el.parentElement.clientHeight * 0.45;
      setQuery({ above, start: end - token.length, end, value: token.slice(token.startsWith("@") ? 1 : 2) });
      select(0);
    } else setQuery(null);
    patch(setPageText(p, page.id, el.value));
  }
  function insert(t) {
    const { start, end } = query;
    const token = "[[" + t.title.replace(/[\r\n]+/g, " ") + "]]";
    const suffix = page.text.slice(end).replace(/^\]\]/, "");
    const before = page.text.slice(0, start) + token;
    const gap = /^\s/.test(suffix) ? "" : " ";
    caret.current = before.length + gap.length;
    patch(setPageText(p, page.id, before + gap + suffix, { taskId: t.id, start, end: before.length }));
    setQuery(null);
  }
  function renderLine(line, offset) {
    const pieces = [];
    let position = 0;
    for (const ref of page.refs) {
      if (ref.start < offset || ref.start >= offset + line.length) continue;
      const task = p.tasks.find((t) => t.id === ref.taskId);
      pieces.push(line.slice(position, ref.start - offset),
        <span key={ref.start} role="button" tabIndex={0} className="taskref"
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTask(task.id); } }}
           title={"Open " + task.title + " in " + sectionOf(task)}
          onClick={() => openTask(task.id)}>
          <TaskLabel task={task} members={p.members} inline converted={ref.converted} />
        </span>);
      position = ref.end - offset;
    }
    pieces.push(line.slice(position));
    return pieces;
  }
  function toTask(index) {
    const { section, ...fields } = pageLineToTask(p, page.id, index) || {};
    if (!section) return;
    patch(fields);
    say("Added to " + section);
  }

  let offset = 0;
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
          <>
            <small>Delete this page?</small>
            <button onClick={() => ask(false)}>Cancel</button>
            <button
              onClick={() => {
                patch({ ...removePage(p, page.id), activeDoc: "home" });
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
                  {task ? <TaskLabel task={task} members={p.members} /> : a.kind === "image" ? <AssetImage project={p.id} asset={a} /> : <span>{name}</span>}
                </button>
                <button title="Remove attachment" onClick={() => patch({
                  pages: pages.map((b) => b !== page ? b : { ...page, attachments: page.attachments.filter((item) => item !== a) }),
                })}><X /></button>
              </div>
            );
          })}
        </div>
      )}
      <div className="notes">
        {query && matches.length > 0 && (
          <div className={"taskpicker" + (query.above ? " above" : "")} ref={picker} role="listbox" aria-label="Link a task"
            onPointerDown={(e) => e.preventDefault()}>
            {matches.map((t, i) => (
              <button key={t.id} role="option" aria-selected={i === active} tabIndex={-1}
                onClick={() => insert(t)}>
                <TaskLabel task={t} members={p.members} /><small>{sectionOf(t)}</small>
              </button>
            ))}
          </div>
        )}
        <div className="notebody">
          <div className="notemirror">
            {lines.map((line, i) => {
              const idea = ideaLine.exec(line);
              const done = !idea && doneLine.exec(line);
              const start = offset;
              offset += line.length + 1;
              const task = done && !page.refs.some((ref) => ref.start === start) &&
                p.tasks.find((a) => a.title.toLowerCase() === done[1].trim().toLowerCase());
              const h = heading.exec(line);
              return (
                <div
                  key={i}
                  className={idea ? "idea" : done ? "converted" : h ? "h" + h[1].length : undefined}
                >
                  {line ? renderLine(line, start) : "\u200b"}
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
                      onClick={() => openTask(task.id)}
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
            ref={editor}
            placeholder="Write here. @ task, - idea"
            value={page.text}
            onChange={(e) => edit(e.target)}
            onBlur={() => setQuery(null)}
            onPointerDown={() => setQuery(null)}
            onKeyDown={(e) => {
              if (!query || e.nativeEvent.isComposing) return;
              if (["Escape", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return setQuery(null);
              if (!matches.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                select((active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
              } else if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                insert(matches[active]);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
