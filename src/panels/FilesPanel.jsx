import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Download, File, GripVertical, ImagePlus, Plus, Trash2, UploadCloud } from "lucide-react";
import { localFiles } from "../localFiles.js";
import { emit, imageType, prepareDrop, receive, startDrag } from "./drop.js";
import { download } from "../transfer.js";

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

function Thumb({ file }) {
  const [src, set] = useState("");
  useEffect(() => {
    if (!imageType.test(file.type)) return;
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return src ? <img alt="" loading="lazy" src={src} /> : <File />;
}

const size = (n) =>
  n < 1024 ? n + " B" : n < 1048576 ? Math.ceil(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB";

export default function FilesPanel({ p, patch, say }) {
  const input = useRef();
  const latest = useRef();
  useLayoutEffect(() => {
    latest.current = p;
    return () => { latest.current = null; };
  });
  const [rows, set] = useState([]);
  const [selected, select] = useState("");
  const [confirm, ask] = useState(false);
  const current = rows.find((a) => a.id === selected);

  async function run(action, payload) {
    try {
      set(await localFiles(p.id, action, payload));
      select("");
      ask(false);
    } catch {
      say("Couldn't reach file storage.");
    }
  }
  useEffect(() => {
    run("list");
    const refresh = (e) => e.detail === p.id && run("list");
    window.addEventListener("planner:files", refresh);
    return () => window.removeEventListener("planner:files", refresh);
  }, [p.id]);

  const add = (files) => files.length && run("add", [...files]);
  return (
    <div className="files">
      <input
        hidden
        type="file"
        multiple
        ref={input}
        aria-label="Add files"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      {current ? (
        <>
          <div className="pagebar">
            <button title="Back to files" onClick={() => select("")}>
              <ArrowLeft />
            </button>
            <span className="grow">{current.file.name}</span>
            {imageType.test(current.file.type) && (
              <button
                title="Use on whiteboard"
                onClick={async () => {
                  try {
                    const assets = await prepareDrop(p.id, "sketch", [{ kind: "file", file: current.file }]);
                    if (!latest.current) return;
                    patch(receive(latest.current, "sketch", assets));
                    say("Added to whiteboard");
                  } catch {
                    say("Couldn’t add this image");
                  }
                }}
              >
                <ImagePlus />
              </button>
            )}
            <button title="Download" onClick={() => download(current.file.name, current.file)}>
              <Download />
            </button>
            {confirm ? (
              <button onClick={() => run("remove", current.id)}>Remove</button>
            ) : (
              <button title="Remove file" onClick={() => ask(true)}>
                <Trash2 />
              </button>
            )}
          </div>
          <div className="filepreview">
            <Preview key={current.id} file={current.file} />
          </div>
        </>
      ) : rows.length ? (
        <>
          <div className="pagebar">
            <div className="spacer" />
            <button title="Add files" onClick={() => input.current.click()}>
              <Plus />
            </button>
          </div>
          <div className="filelist">
            {rows.map(({ id, file }) => (
              <button key={id} title="Drag onto a task or panel" draggable onDragStart={(e) => startDrag(e, { kind: "file", id, name: file.name })}
                onClick={() => select(id)}>
                <ResourceGrip payload={{ kind: "file", id, name: file.name }} />
                <Thumb file={file} />
                <span>{file.name}</span>
                <small>{size(file.size)}</small>
              </button>
            ))}
          </div>
        </>
      ) : (
        <button className="dropzone" onClick={() => input.current.click()}>
          <UploadCloud />
          Drop files here
        </button>
      )}
    </div>
  );
}
