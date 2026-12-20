import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowUpDown, Download, File, FileArchive, FileAudio, FileCode, FileImage, FileText, FileVideo,
  GripVertical, ImagePlus, LayoutGrid, Link2, List, Pencil, Plus, Trash2, Undo2, UploadCloud,
} from "lucide-react";
import { localFiles } from "../localFiles.js";
import { uid } from "../model.js";
import { canDrop, emit, imageType, mime, prepareDrop, receive, startDrag } from "./drop.js";
import { download } from "../transfer.js";
import { safeURL } from "./urls.js";

const readable = (f) =>
  f.type.startsWith("text/") || /\.(js|json|md|csv|txt|tsx|jsx|py|css)$/i.test(f.name);

// Touch browsers reserve a long press on a link for the system menu.
// A dedicated grip leaves the rest of the row free to tap or scroll.
export function ResourceGrip({ payload }) {
  const drag = useRef();
  function finish(e, cancel = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    d.ghost.remove();
    if (!cancel && d.moved) emit("drop", e, payload);
    emit("dragend", e, payload);
  }
  useEffect(() => () => {
    if (drag.current) {
      drag.current.ghost.remove();
      window.dispatchEvent(new CustomEvent("planner:dragend"));
    }
  }, []);
  return (
    <span className="resource-grip" title="Drag onto a task or panel"
      onPointerDown={(e) => {
        if (e.button !== 0 || drag.current) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        const ghost = document.createElement("div");
        ghost.className = "resource-drag";
        ghost.textContent = payload.name || payload.title;
        drag.current = { id: e.pointerId, ghost };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved) document.body.append(d.ghost);
        d.moved = true;
        d.ghost.style.transform = `translate(${e.clientX}px,${e.clientY - 40}px)`;
        emit("dragmove", e, payload);
      }}
      onPointerUp={(e) => finish(e)}
      onLostPointerCapture={(e) => finish(e, true)}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <GripVertical />
    </span>
  );
}

function Preview({ file }) {
  const [url, point] = useState("");
  const [text, load] = useState("");
  useEffect(() => {
    let live = true;
    const u = URL.createObjectURL(file);
    point(u);
    if (readable(file))
      file
        .slice(0, 160000)
        .text()
        .then((s) => live && load(s));
    return () => {
      live = false;
      URL.revokeObjectURL(u);
    };
  }, [file]);
  if (!url) return null;
  if (imageType.test(file.type)) return <img src={url} alt={file.name} />;
  if (file.type === "application/pdf") return <iframe title={file.name} src={url} />;
  if (file.type.startsWith("audio/")) return <audio controls src={url} />;
  if (file.type.startsWith("video/")) return <video controls src={url} />;
  if (readable(file)) return <pre>{text}</pre>;
  return <p className="muted">Download this file to open it.</p>;
}

const ext = (n) => (n.split(".").pop() || "").toLowerCase();
export function kindIcon(file) {
  const t = file.type, e = ext(file.name);
  if (imageType.test(t) || t.startsWith("image/")) return FileImage;
  if (t.startsWith("audio/")) return FileAudio;
  if (t.startsWith("video/")) return FileVideo;
  if (/zip|compressed|tar|gzip/.test(t) || /^(zip|rar|7z|tar|gz)$/.test(e)) return FileArchive;
  if (/^(js|jsx|ts|tsx|json|py|css|html|c|cpp|java|sh)$/.test(e)) return FileCode;
  if (t === "application/pdf" || t.startsWith("text/") || /^(md|txt|doc|docx|csv|pdf)$/.test(e)) return FileText;
  return File;
}

function Thumb({ file, big }) {
  const [src, set] = useState("");
  useEffect(() => {
    if (!imageType.test(file.type)) return;
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const Icon = kindIcon(file);
  return src ? <img alt="" draggable={false} loading="lazy" src={src} /> : <Icon />;
}

function Favicon({ url }) {
  const [bad, fail] = useState(false);
  const origin = new URL(url).origin;
  return bad
    ? <Link2 />
    : <img alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer" src={origin + "/favicon.ico"} onError={() => fail(true)} />;
}

const size = (n) =>
  n < 1024 ? n + " B" : n < 1048576 ? Math.ceil(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";
const sorts = { date: "Newest", name: "Name", type: "Type" };
const viewKey = "planner-files-view";
let startedHere = false;

export default function FilesPanel({ p, patch, say }) {
  const input = useRef();
  const root = useRef();
  const latest = useRef();
  useLayoutEffect(() => {
    latest.current = { p, patch, say };
    return () => { latest.current = null; };
  });
  const [rows, set] = useState([]);
  const [selected, select] = useState("");
  const [renaming, rename] = useState("");
  const [adding, addLink] = useState(false);
  const [undo, setUndo] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState(() => localStorage[viewKey] || "grid");
  const [sort, setSort] = useState("date");
  const current = rows.find((a) => a.id === selected);

  async function run(action, payload, keep) {
    try {
      set(await localFiles(p.id, action, payload));
      if (!keep) select("");
    } catch {
      say("Couldn't reach file storage.");
    }
  }
  useEffect(() => {
    run("list");
    const refresh = (e) => e.detail === p.id && run("list", undefined, true);
    window.addEventListener("planner:files", refresh);
    return () => window.removeEventListener("planner:files", refresh);
  }, [p.id]);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);

  // The drop zone only exists while something droppable is being dragged.
  useEffect(() => {
    const native = (e) => {
      const types = Array.from(e.dataTransfer?.types || []);
      if (types.includes("Files") || types.includes("text/uri-list") || (types.includes(mime) && !startedHere))
        setDragging(true);
    };
    const end = () => { startedHere = false; setDragging(false); };
    const leave = (e) => { if (!e.relatedTarget) setDragging(false); };
    const bus = (e) => {
      const { payload } = e.detail;
      setDragging(payload?.from !== "files" && canDrop("files", payload));
    };
    const on = [
      ["dragenter", native], ["dragleave", leave], ["drop", end], ["dragend", end],
      ["planner:dragmove", bus], ["planner:drop", end], ["planner:dragend", end],
    ];
    on.forEach(([t, h]) => window.addEventListener(t, h));
    return () => on.forEach(([t, h]) => window.removeEventListener(t, h));
  }, []);

  // Pasting a link adds it; pasting files stores them.
  useEffect(() => {
    function paste(e) {
      const el = root.current;
      if (!el || !(el.matches(":hover") || el.contains(document.activeElement))) return;
      if (e.target.closest?.("input, textarea, [contenteditable]")) return;
      const files = Array.from(e.clipboardData?.files || []);
      const text = e.clipboardData?.getData("text/plain") || "";
      if (files.length) { e.preventDefault(); run("add", files, true); return; }
      if (safeURL(text.trim())) { e.preventDefault(); saveLink(text.trim()); }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [p.id]);

  function saveLink(raw, name) {
    const url = safeURL(raw);
    const now = latest.current;
    if (!url || !now) return say("Enter an https link.");
    if ((now.p.bookmarks || []).some((b) => b.url === url)) return say("Already saved");
    now.patch({ bookmarks: [...(now.p.bookmarks || []), { id: uid(), name: name || new URL(url).hostname, url, added: Date.now() }] });
  }

  const links = (p.bookmarks || []).filter((b) => safeURL(b.url));
  const items = [
    ...rows.map((r) => ({ key: r.id, kind: "file", name: r.file.name, time: r.time, file: r.file, row: r })),
    ...links.map((b) => ({ key: b.id, kind: "link", name: b.name, url: safeURL(b.url), time: b.added || 0 })),
  ].sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name)
      : sort === "type" ? (a.kind === b.kind ? ext(a.name).localeCompare(ext(b.name)) || a.name.localeCompare(b.name) : a.kind === "link" ? -1 : 1)
        : b.time - a.time);

  async function commitName(item, value) {
    rename("");
    const name = value.trim();
    if (!name || name === item.name) return;
    if (item.kind === "link") {
      latest.current.patch({ bookmarks: latest.current.p.bookmarks.map((b) => (b.id === item.key ? { ...b, name } : b)) });
    } else await run("rename", { id: item.key, name }, true).then(() => run("list", undefined, true));
  }
  async function remove(item) {
    if (item.kind === "link") {
      const link = links.find((b) => b.id === item.key);
      latest.current.patch({ bookmarks: p.bookmarks.filter((b) => b.id !== item.key) });
      setUndo({ name: item.name, link });
    } else {
      await run("remove", item.key, true);
      setUndo({ name: item.name, row: item.row });
    }
  }
  async function restore() {
    const u = undo;
    setUndo(null);
    if (u.row) await run("restore", [u.row], true);
    else if (latest.current) {
      const now = latest.current;
      now.patch({ bookmarks: [...(now.p.bookmarks || []), u.link] });
    }
  }
  const payloadOf = (item) =>
    item.kind === "link"
      ? { kind: "link", url: item.url, title: item.name, from: "files" }
      : { kind: "file", id: item.key, name: item.name, from: "files" };

  const grid = view === "grid";
  return (
    <div className="files" ref={root} tabIndex={-1}>
      <input hidden type="file" multiple ref={input} aria-label="Add files"
        onChange={(e) => { run("add", [...e.target.files], true); e.target.value = ""; }} />
      {current ? (
        <>
          <div className="pagebar">
            <button title="Back to files" onClick={() => select("")}><ArrowLeft /></button>
            <span className="grow">{current.file.name}</span>
            {imageType.test(current.file.type) && (
              <button title="Use on whiteboard"
                onClick={async () => {
                  try {
                    const assets = await prepareDrop(p.id, "sketch", [{ kind: "file", file: current.file }]);
                    if (!latest.current) return;
                    patch(receive(latest.current.p, "sketch", assets));
                    say("Added to whiteboard");
                  } catch {
                    say("Couldn’t add this image");
                  }
                }}>
                <ImagePlus />
              </button>
            )}
            <button title="Download" onClick={() => download(current.file.name, current.file)}><Download /></button>
            <button title="Remove file" onClick={() => { select(""); remove({ kind: "file", key: current.id, name: current.file.name, row: current }); }}>
              <Trash2 />
            </button>
          </div>
          <div className="filepreview"><Preview key={current.id} file={current.file} /></div>
        </>
      ) : (
        <>
          <div className="pagebar">
            {items.length > 0 && <>
              <button title={grid ? "List view" : "Grid view"} aria-label={grid ? "List view" : "Grid view"} onClick={() => { const v = grid ? "list" : "grid"; localStorage[viewKey] = v; setView(v); }}>
                {grid ? <List /> : <LayoutGrid />}
              </button>
              <button title={"Sort: " + sorts[sort]} aria-label={"Sort: " + sorts[sort]} onClick={() => setSort(Object.keys(sorts)[(Object.keys(sorts).indexOf(sort) + 1) % 3])}>
                <ArrowUpDown />
              </button>
            </>}
            <div className="spacer" />
            <button title={adding ? "Cancel" : "Add link"} aria-label={adding ? "Cancel" : "Add link"} onClick={() => addLink(!adding)}><Link2 /></button>
            <button title="Add files" aria-label="Add files" onClick={() => input.current.click()}><Plus /></button>
          </div>
          {adding && (
            <form className="inlineform" onSubmit={(e) => {
              e.preventDefault();
              const field = e.target.elements.address;
              if (!safeURL(field.value)) { field.setCustomValidity("Enter an https link."); field.reportValidity(); return; }
              saveLink(field.value);
              addLink(false);
            }}>
              <input name="address" type="url" required placeholder="https://" aria-label="Link address" autoFocus
                onChange={(e) => e.target.setCustomValidity("")} />
              <button>Add</button>
            </form>
          )}
          {items.length ? (
            <div className={"fscroll " + (grid ? "fgrid" : "flist")}>
              {items.map((item) => {
                const payload = payloadOf(item);
                const label = renaming === item.key ? (
                  <input className="fname" aria-label="Name" defaultValue={item.name} autoFocus
                    onFocus={(e) => e.target.select()} onClick={(e) => e.stopPropagation()}
                    onBlur={(e) => commitName(item, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.target.blur();
                      if (e.key === "Escape") { e.target.value = item.name; e.target.blur(); }
                    }} />
                ) : (
                  <span className="fnamelabel" onDoubleClick={(e) => { e.preventDefault(); rename(item.key); }}>{item.name}</span>
                );
                const body = (
                  <>
                    <span className="ficon">{item.kind === "link" ? <Favicon url={item.url} /> : <Thumb file={item.file} />}</span>
                    {label}
                    <small>{item.kind === "link" ? new URL(item.url).hostname : size(item.file.size)}</small>
                  </>
                );
                return (
                  <div key={item.key} className="fitem" data-kind={item.kind}
                    draggable={renaming !== item.key}
                    onDragStart={(e) => { startedHere = true; startDrag(e, payload); }}
                    onDragEnd={() => { startedHere = false; }}>
                    <ResourceGrip payload={payload} />
                    {item.kind === "link" ? (
                      <a className="fmain" href={item.url} target="_blank" rel="noreferrer" draggable={false}
                        title={item.url}>{body}</a>
                    ) : (
                      <button className="fmain" title={item.name} onClick={() => select(item.key)}>{body}</button>
                    )}
                    <span className="factions">
                      <button title={"Rename " + item.name} onClick={() => rename(item.key)}><Pencil /></button>
                      <button title={"Remove " + item.name} onClick={() => remove(item)}><Trash2 /></button>
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <button className="fempty" onClick={() => input.current.click()}>
              <UploadCloud />
              <span>Drop files, paste a link or click to upload</span>
            </button>
          )}
        </>
      )}
      {dragging && <div className="fveil" aria-hidden="true"><UploadCloud /></div>}
      {undo && (
        <div className="undobar" role="status">
          <span>Removed {undo.name}</span>
          <button title="Undo remove" onClick={restore}><Undo2 /></button>
        </div>
      )}
    </div>
  );
}
