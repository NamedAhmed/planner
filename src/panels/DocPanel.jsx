import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight, AtSign, Bold, Check, Code, Heading1, Heading2, Heading3, Image as ImageIcon, Italic,
  Link2, List, ListChecks, ListOrdered, Minus, Plus, Quote, SquareCode, Strikethrough, Trash2, X,
} from "lucide-react";
import { AssetImage, openAsset } from "./assets.jsx";
import { prepareDrop, receive, startDrag } from "./drop.js";
import { safeURL } from "./urls.js";
import { doneLine, ideaLine, sectionOf } from "../model.js";
import {
  addPage, applySlash, continueList, deleteRef, linkSelection, livePage, markdownShortcut, pageLineToTask, pagesOf,
  pasteLink, refAt, removePage, setLineKind, setPageText, slashMatches, slashQuery, toggleCheck, toggleWrap,
} from "./docModel.js";
import "./ctrlHeld.js";
import { Confirm } from "./Confirm.jsx";

const heading = /^\s*(#{1,3})\s/;
const SLASH_ICONS = { h1: Heading1, h2: Heading2, h3: Heading3, ul: List, ol: ListOrdered, todo: ListChecks,
  quote: Quote, rule: Minus, code: SquareCode, task: AtSign, image: ImageIcon };
// Bold thickens with a stroke, not a heavier weight, so the mirror keeps the textarea's glyph widths.
const INLINE = /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\(https:\/\/[^)\s]+\)|(?<![*\w])\*[^*\s][^*\n]*?\*(?![*\w])|(?<![\w_])_[^_\s][^_\n]*?_(?![\w_]))/g;
export function inlineMarks(text, key = "") {
  const out = [];
  let at = 0, m;
  INLINE.lastIndex = 0;
  while ((m = INLINE.exec(text))) {
    const t = m[0], k = key + m.index;
    if (m.index > at) out.push(text.slice(at, m.index));
    const mk = (v, n) => <span key={n} className="mk">{v}</span>;
    if (t.startsWith("[")) {
      const close = t.indexOf("](");
      out.push(<span key={k} className="lk">{mk("[", 0)}<span>{t.slice(1, close)}</span>{mk(t.slice(close), 1)}</span>);
    } else {
      const n = t.startsWith("**") || t.startsWith("~~") ? 2 : 1;
      const cls = t[0] === "`" ? "ic" : t.startsWith("**") ? "ib" : t.startsWith("~~") ? "is" : "ii";
      out.push(<span key={k} className={cls}>{mk(t.slice(0, n), 0)}{t.slice(n, -n)}{mk(t.slice(-n), 1)}</span>);
    }
    at = m.index + t.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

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
    {!inline && !converted && task.steps?.length > 0 && (
      <span className="chiplet">{task.steps.filter((s) => s.done).length}/{task.steps.length}</span>
    )}
    {!inline && !converted && task.issue?.number && <span className="chiplet">#{task.issue.number}</span>}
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
  const editor = useRef(), picker = useRef(), caret = useRef(), notes = useRef(), upload = useRef();
  const [query, setQuery] = useState(null);
  const [selected, select] = useState(0);
  const [slash, setSlash] = useState(null);
  const [tools, setTools] = useState(null);
  const hist = useRef({ id: null, stack: [], i: 0, typing: false, t: 0 });
  const live = useRef();
  live.current = { p, patch, say, page };
  const items = slash ? slashMatches(slash.value) : [];
  const pick = Math.min(selected, items.length - 1);
  const matches = query ? p.tasks.filter((t) =>
    (t.title + " " + sectionOf(t)).toLowerCase().includes(query.value.toLowerCase())) : [];
  const active = Math.min(selected, matches.length - 1);
  useLayoutEffect(() => {
    if (caret.current != null) {
      const [a, b] = caret.current;
      editor.current.focus();
      editor.current.setSelectionRange(a, b);
      caret.current = null;
      measure(editor.current);
    }
  });
  useEffect(() => {
    picker.current?.children[query ? active : pick]?.scrollIntoView({ block: "nearest" });
  }, [active, pick, query, slash]);
  // The browser's own undo breaks once text is set from code, so the doc keeps its own history.
  useEffect(() => {
    const el = editor.current;
    const before = (e) => {
      if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
        e.preventDefault();
        go(e.inputType === "historyUndo" ? -1 : 1);
      }
    };
    el.addEventListener("beforeinput", before);
    return () => el.removeEventListener("beforeinput", before);
  }, []);
  // Save new page text as one history step. Task chips are kept with it, so
  // undoing a deleted chip brings the chip back, not plain "[[Name]]" text.
  function commit(text, a, b, typing, added) {
    const { p, patch, page: pg } = live.current;
    const next = setPageText(p, pg.id, text, added);
    const refs = next.pages.find((x) => x.id === pg.id)?.refs || [];
    const h = hist.current;
    if (h.id !== pg.id) Object.assign(h, { id: pg.id, stack: [{ text: pg.text, refs: pg.refs, a: 0, b: 0 }], i: 0, typing: false });
    const now = Date.now();
    h.stack.length = h.i + 1;
    const entry = { text, refs, a, b };
    if (typing && h.typing && now - h.t < 1000) h.stack[h.i] = entry;
    else {
      h.stack.push(entry);
      h.i++;
      if (h.stack.length > 300) { h.stack.shift(); h.i--; }
    }
    h.typing = typing;
    h.t = now;
    patch(next);
  }
  function go(dir) {
    const h = hist.current, { p, patch, page } = live.current;
    if (h.id !== page.id) return;
    const i = h.i + dir;
    if (i < 0 || i >= h.stack.length) return;
    h.i = i;
    h.typing = false;
    const e = h.stack[i];
    caret.current = [e.a, e.b];
    patch({ pages: pagesOf(p).map((a) => a.id === page.id ? { ...a, text: e.text, refs: e.refs || [] } : a) });
  }
  // Apply an editing result: one undo step, text and selection together.
  function apply(r) {
    if (!r) return;
    caret.current = [r.start, r.end];
    commit(r.text, r.start, r.end, false);
    setSlash(null);
    detect(r.text, r.end, editor.current);
  }
  // Floating toolbar: sits above the first selected line (or word, when it wraps).
  function measure(el) {
    const a = el.selectionStart, b = el.selectionEnd;
    if (a === b || document.activeElement !== el || !notes.current) return setTools(null);
    const mirror = el.previousElementSibling, box = notes.current.getBoundingClientRect();
    const index = el.value.slice(0, a).split("\n").length - 1;
    const row = mirror.children[Math.min(index, mirror.children.length - 1)];
    if (!row) return setTools(null);
    const col = a - (el.value.lastIndexOf("\n", a - 1) + 1);
    let rect = null;
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(), seen = 0; n && !rect; n = walker.nextNode()) {
      if (n.parentElement.closest(".totask")) continue;
      if (seen + n.length >= col) {
        const r = document.createRange();
        r.setStart(n, col - seen);
        r.setEnd(n, col - seen);
        rect = r.getClientRects()[0] || null;
      }
      seen += n.length;
    }
    rect ||= row.getBoundingClientRect();
    const top = rect.top - box.top;
    setTools((t) => {
      const next = { x: Math.max(0, rect.left - box.left - 8), y: top < 40 ? top + rect.height + 6 : top - 38 };
      return t && t.x === next.x && t.y === next.y ? t : next;
    });
  }
  function detect(value, end, el) {
    const match = /((?:^|(?<=\s))@[^@\n]*|\[\[[^\]\n]*)$/.exec(value.slice(0, end));
    const sl = !match && slashQuery(value, end);
    if (match || sl) {
      const line = value.slice(0, end).split("\n").length - 1;
      const mirror = el.previousElementSibling;
      const row = mirror.children[Math.min(line, mirror.children.length - 1)];
      const above = row.offsetTop - el.parentElement.scrollTop > el.parentElement.clientHeight * 0.45;
      if (match) {
        const token = match[1];
        setQuery({ above, start: end - token.length, end, value: token.slice(token.startsWith("@") ? 1 : 2) });
        setSlash(null);
      } else {
        setSlash({ ...sl, above });
        setQuery(null);
      }
      select(0);
    } else { setQuery(null); setSlash(null); }
  }
  function edit(el, inputType) {
    let value = el.value, end = el.selectionStart;
    const short = inputType === "insertText" && markdownShortcut(value, end);
    if (short) { value = short.text; end = short.start; caret.current = [end, end]; }
    commit(value, end, end, !short);
    detect(value, end, el);
  }
  async function addImages(files) {
    const list = Array.from(files);
    if (!list.length) return;
    try {
      const assets = await prepareDrop(p.id, "doc", list.map((file) => ({ kind: "file", file })));
      const now = live.current;
      now.patch(receive(now.p, "doc", assets));
      now.say("Added " + (list.length > 1 ? list.length + " files" : list[0].name || "image"));
    } catch (error) {
      live.current.say(error.message || "Couldn't add this image");
    }
  }
  function choose(item) {
    const r = applySlash(page.text, slash, item.id);
    apply(r);
    if (item.id === "image") upload.current?.click();
  }
  const wrap = (mark) => (el) => apply(toggleWrap(el.value, el.selectionStart, el.selectionEnd, mark));
  const kind = (k) => (el) => apply(setLineKind(el.value, el.selectionStart, el.selectionEnd, k));
  const link = (el) => apply(linkSelection(el.value, el.selectionStart, el.selectionEnd));
  const TOOLS = [
    ["Bold (Ctrl+B)", Bold, wrap("**")], ["Italic (Ctrl+I)", Italic, wrap("*")],
    ["Strikethrough", Strikethrough, wrap("~~")], ["Code (Ctrl+E)", Code, wrap("`")],
    ["Link (Ctrl+K)", Link2, link], [],
    ["Heading 1", Heading1, kind("h1")], ["Heading 2", Heading2, kind("h2")], ["Heading 3", Heading3, kind("h3")], [],
    ["Bulleted list", List, kind("ul")], ["Numbered list", ListOrdered, kind("ol")],
    ["Checklist", ListChecks, kind("todo")], ["Quote", Quote, kind("quote")],
  ];
  function shortcut(e) {
    const el = e.target, mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (mod && !e.altKey && key === "z") return go(e.shiftKey ? 1 : -1), true;
    if (mod && !e.altKey && key === "y") return go(1), true;
    if (mod && !e.altKey && !e.shiftKey && "bie".includes(key) && key.length === 1)
      return wrap({ b: "**", i: "*", e: "`" }[key])(el), true;
    if (mod && !e.altKey && !e.shiftKey && key === "k") return link(el), true;
    if (mod && e.shiftKey && key === "x") return wrap("~~")(el), true;
    if (mod && e.altKey && /^Digit[123]$/.test(e.code)) return kind("h" + e.code.slice(5))(el), true;
    if (mod && e.shiftKey && { Digit7: "ol", Digit8: "ul", Digit9: "todo", Period: "quote" }[e.code])
      return kind({ Digit7: "ol", Digit8: "ul", Digit9: "todo", Period: "quote" }[e.code])(el), true;
    if (mod && key === "enter") { const r = toggleCheck(el.value, el.selectionStart); if (r) return apply(r), true; }
    if (key === "enter" && !mod && !e.shiftKey && !e.altKey) {
      const r = continueList(el.value, el.selectionStart, el.selectionEnd);
      if (r) return apply(r), true;
    }
    return false;
  }
  function insert(t) {
    const { start, end } = query;
    const token = "[[" + t.title.replace(/[\r\n]+/g, " ") + "]]";
    const suffix = page.text.slice(end).replace(/^\]\]/, "");
    const before = page.text.slice(0, start) + token;
    const gap = /^\s/.test(suffix) ? "" : " ";
    caret.current = [before.length + gap.length, before.length + gap.length];
    commit(before + gap + suffix, caret.current[0], caret.current[1], false, { taskId: t.id, start, end: before.length });
    setQuery(null);
  }
  function renderLine(line, offset, plain) {
    if (plain) return [line];
    const pieces = [];
    let position = 0;
    for (const ref of page.refs) {
      if (ref.start < offset || ref.start >= offset + line.length) continue;
      const task = p.tasks.find((t) => t.id === ref.taskId);
      pieces.push(...inlineMarks(line.slice(position, ref.start - offset), "r" + position),
        <span key={ref.start} role="button" tabIndex={0} className="taskref"
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTask(task.id); } }}
           title={"Open " + task.title + " in " + sectionOf(task)}
          onClick={() => openTask(task.id)}>
          <TaskLabel task={task} members={p.members} inline converted={ref.converted} />
        </span>);
      position = ref.end - offset;
    }
    pieces.push(...inlineMarks(line.slice(position), "e"));
    return pieces;
  }
  function toTask(index) {
    const { section, ...fields } = pageLineToTask(p, page.id, index) || {};
    if (!section) return;
    patch(fields);
    say("Added to " + section);
  }

  let offset = 0, fenced = false;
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
      <div className="notes" ref={notes}>
        <input ref={upload} type="file" accept="image/*" multiple hidden aria-label="Add image"
          onChange={(e) => { addImages(e.target.files); e.target.value = ""; }} />
        {tools && (
          <div className="seltools" role="toolbar" aria-label="Format" style={{ left: tools.x, top: tools.y }}
            onPointerDown={(e) => e.preventDefault()}>
            {TOOLS.map(([label, Icon, run], i) => Icon ? (
              <button key={label} title={label} aria-label={label.replace(/ \(.*\)/, "")}
                onClick={() => run(editor.current)}><Icon /></button>
            ) : <i key={i} aria-hidden="true" />)}
          </div>
        )}
        {slash && items.length > 0 && (
          <div className={"taskpicker slashmenu" + (slash.above ? " above" : "")} ref={picker} role="listbox" aria-label="Insert block"
            onPointerDown={(e) => e.preventDefault()}>
            {items.map((it, i) => {
              const Icon = SLASH_ICONS[it.id];
              return (
                <button key={it.id} role="option" aria-selected={i === pick} tabIndex={-1} onClick={() => choose(it)}>
                  <Icon />{it.label}
                </button>
              );
            })}
          </div>
        )}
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
              const fence = /^\s*```/.test(line);
              const code = fenced || fence;
              if (fence) fenced = !fenced;
              const cls = code ? "code" : idea ? "idea" : done ? "converted" : h ? "h" + h[1].length
                : /^\s*> /.test(line) ? "quote" : /^\s*- \[[xX]\] /.test(line) ? "ticked"
                : /^\s*---+\s*$/.test(line) ? "rule" : undefined;
              return (
                <div
                  key={i}
                  className={cls}
                >
                  {line ? renderLine(line, start, code) : "\u200b"}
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
            placeholder="Write, or type / for blocks"
            value={page.text}
            onChange={(e) => edit(e.target, e.nativeEvent.inputType)}
            onSelect={(e) => measure(e.target)}
            onBlur={() => { setQuery(null); setSlash(null); setTools(null); }}
            onPointerDown={() => { setQuery(null); setSlash(null); }}
            onScroll={() => setTools(null)}
            onPaste={(e) => {
              const el = e.target, files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
              if (files.length) { e.preventDefault(); return addImages(files); }
              const r = pasteLink(el.value, el.selectionStart, el.selectionEnd, e.clipboardData.getData("text/plain"));
              if (r) { e.preventDefault(); apply(r); }
            }}
            onClick={(e) => {
              if (!(e.ctrlKey || e.metaKey)) return;
              const el = e.target, at = el.selectionStart;
              const ref = refAt(page.refs, at);
              if (ref) return openTask(ref.taskId);
              for (const m of el.value.matchAll(/\[[^\]\n]*\]\((https:\/\/[^)\s]+)\)/g))
                if (at >= m.index && at <= m.index + m[0].length && safeURL(m[1])) window.open(m[1], "_blank", "noopener,noreferrer");
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (slash && items.length) {
                if (e.key === "Escape") { e.preventDefault(); return setSlash(null); }
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  return select((pick + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
                }
                if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); return choose(items[pick]); }
              }
              if (!query && shortcut(e)) return e.preventDefault();
              const cut = !e.altKey && !e.ctrlKey && !e.metaKey &&
                deleteRef(e.target.value, page.refs, e.target.selectionStart, e.target.selectionEnd, e.key);
              if (cut) { e.preventDefault(); setQuery(null); return apply(cut); }
              if (!query) return;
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
