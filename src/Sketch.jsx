import React, { useRef, useState, useEffect } from "react";
import {
  ImagePlus,
  PenLine,
  Undo2,
  Redo2,
  Trash2,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  Square,
  Move,
  ArrowUpRight,
  Minus,
} from "lucide-react";

async function reference(key, write) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("planner-references", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("images");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "images",
        write === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("images");
      const req =
        write === undefined
          ? store.get(key)
          : write === null
            ? store.delete(key)
            : store.put(write, key);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
function Station() {
  return (
    <g className="station">
      <g
        fill="#84cfff0c"
        stroke="#a4d7ff"
        strokeWidth="2.6"
        strokeLinejoin="round"
      >
        <path d="M75 167H275V86H810V288H617V373H314V288H75Z" />
        <path
          d="M75 219H810M275 167H457M540 167H810M314 288V251M617 288V251M433 288H494M396 288H314M530 288H617"
          fill="none"
        />
        <path d="M127 199V167M141 199V167M155 199V167M169 199V167M183 199V167M197 199V167M211 199V167" />
        {[345, 465, 585, 705].map((x) => (
          <g key={x}>
            <rect x={x - 39} y="106" width="78" height="40" rx="6" />
            <path d={`M${x - 26} 106V146M${x + 26} 106V146`} />
          </g>
        ))}
        <path d="M314 335H374V373M557 373V335H617M710 219V288M741 219V288M772 219V288" />
      </g>
      <g fontSize="19" letterSpacing="2" textAnchor="middle" fill="#d8ecff">
        <text x="539" y="60">
          PLATFORM 02
        </text>
        <text x="170" y="145">
          STAIRS
        </text>
        <text x="461" y="414">
          TICKET HALL
        </text>
        <text x="753" y="321">
          GATES
        </text>
      </g>
      <path
        d="M105 253H357Q380 253 380 276V305Q380 323 400 323H499Q518 323 518 300V211Q518 192 538 192H757"
        stroke="#ffd58b"
        strokeWidth="4"
        strokeDasharray="8 9"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="105" cy="253" r="9" fill="#ffdb90" />
      <circle
        cx="461"
        cy="323"
        r="8"
        stroke="#ffdb90"
        strokeWidth="4"
        fill="#264265"
      />
      <path
        d="M739 179L758 192 739 205"
        stroke="#ffdb90"
        strokeWidth="4"
        fill="none"
      />
    </g>
  );
}
export default function Sketch({ p, patch, say }) {
  const [src, setSrc] = useState(""),
    [revision, reload] = useState(0),
    [color, ink] = useState("#ffcd78"),
    [tool, choose] = useState("pen"),
    [live, draw] = useState(""),
    [redo, saveRedo] = useState([]),
    [zoom, scale] = useState(1);
  const svg = useRef(null),
    file = useRef(null),
    drawing = useRef(null);
  const sample = p.name === "Night Shift" && !p.hidePlan && !src;
  const colors = p.inkColors || [];
  useEffect(() => {
    let cancelled = false,
      url;
    reference(p.id)
      .then((blob) => {
        if (cancelled) return;
        if (blob) url = URL.createObjectURL(blob);
        setSrc(url || "");
      })
      .catch(() => say("Reference storage unavailable."));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [p.id, revision]);
  async function load(blob) {
    if (blob && !/^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type))
      return say("Choose a PNG, JPEG, GIF, WebP or AVIF image.");
    try {
      await reference(p.id, blob);
      reload((r) => r + 1);
      scale(1);
      if (blob) say("Reference saved on this device.");
    } catch {
      say("Could not save that image on this device.");
    }
  }
  function coords(e) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current.getScreenCTM().inverse(),
    );
    return [Math.round(pt.x), Math.round(pt.y)];
  }
  const pan = useRef(null);
  function begin(e) {
    if (e.button !== 0 || drawing.current) return;
    if (tool === "move") {
      const box = svg.current.parentElement;
      pan.current = {
        x: e.clientX + box.scrollLeft,
        y: e.clientY + box.scrollTop,
      };
      svg.current.setPointerCapture(e.pointerId);
      return;
    }
    const [x, y] = coords(e);
    svg.current.setPointerCapture(e.pointerId);
    drawing.current = {
      id: e.pointerId,
      x,
      y,
      line: x + "," + y + " " + (x + 1) + "," + y,
    };
  }
  function paint(e) {
    if (pan.current) {
      const box = svg.current.parentElement;
      box.scrollLeft = pan.current.x - e.clientX;
      box.scrollTop = pan.current.y - e.clientY;
      return;
    }
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    const [x, y] = coords(e);
    if (tool === "box")
      d.line = [
        [d.x, d.y],
        [x, d.y],
        [x, y],
        [d.x, y],
        [d.x, d.y],
      ].join(" ");
    else if (tool === "line") d.line = d.x + "," + d.y + " " + x + "," + y;
    else d.line += " " + x + "," + y;
    draw(d.line);
  }
  function finish(e) {
    pan.current = null;
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    drawing.current = null;
    draw("");
    saveRedo([]);
    patch({
      lines: [...p.lines, d.line],
      inkColors: [...p.lines.map((_, i) => colors[i] || "#82cfff"), color],
    });
  }
  function undo() {
    if (!p.lines.length) return;
    saveRedo([...redo, [p.lines.at(-1), colors[p.lines.length - 1]]]);
    patch({ lines: p.lines.slice(0, -1), inkColors: colors.slice(0, -1) });
  }
  function restore() {
    const entry = redo.at(-1);
    if (!entry) return;
    patch({
      lines: [...p.lines, entry[0]],
      inkColors: [...p.lines.map((_, i) => colors[i]), entry[1]],
    });
    saveRedo(redo.slice(0, -1));
  }
  return (
    <div
      className="sketchpad"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]);
      }}
      onPaste={(e) => {
        if (e.clipboardData.files[0]) load(e.clipboardData.files[0]);
      }}
      tabIndex={0}
    >
      <div className="drawingview">
        <svg
          ref={svg}
          viewBox="0 0 900 460"
          aria-label="Sketch area"
          style={{
            width: zoom * 100 + "%",
            height: zoom * 100 + "%",
            touchAction: "none",
            cursor: tool === "move" ? "grab" : "crosshair",
          }}
          onPointerDown={begin}
          onPointerMove={paint}
          onPointerUp={finish}
          onPointerCancel={() => {
            pan.current = null;
            drawing.current = null;
            draw("");
          }}
        >
          {sample && <Station />}
          {src && (
            <image
              href={src}
              width="900"
              height="460"
              preserveAspectRatio="xMidYMid meet"
            />
          )}
          {p.lines.map((line, i) => (
            <polyline
              key={i}
              points={line}
              fill="none"
              stroke={/^#[0-9a-f]{6}$/i.test(colors[i]) ? colors[i] : "#82cfff"}
              strokeWidth="5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {live && (
            <polyline
              points={live}
              fill="none"
              stroke={color}
              strokeWidth="5"
              strokeLinecap="round"
            />
          )}
        </svg>
        {!sample && !src && !p.lines.length && !live && (
          <span>Draw here or drop an image</span>
        )}
      </div>
      <div className="drawtools">
        {[
          [PenLine, "pen", "Draw"],
          [Minus, "line", "Straight line"],
          [Square, "box", "Rectangle"],
        ].map(([I, id, title]) => (
          <button
            key={id}
            title={title}
            aria-pressed={tool === id}
            onClick={() => choose(id)}
          >
            <I />
          </button>
        ))}
        <label title="Ink colour" style={{ background: color }}>
          <input
            type="color"
            aria-label="Ink colour"
            value={color}
            onChange={(e) => ink(e.target.value)}
          />
        </label>
        <button title="Undo stroke" disabled={!p.lines.length} onClick={undo}>
          <Undo2 />
        </button>
        <button title="Redo stroke" disabled={!redo.length} onClick={restore}>
          <Redo2 />
        </button>
        <div className="spacer" />
        <button title="Upload reference" onClick={() => file.current.click()}>
          <ImagePlus />
        </button>
        <input
          type="file"
          hidden
          ref={file}
          accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
          onChange={(e) => {
            if (e.target.files[0]) load(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {src ? (
          <button title="Remove reference" onClick={() => load(null)}>
            <Trash2 />
          </button>
        ) : (
          p.name === "Night Shift" && (
            <button
              title={sample ? "Hide diagram" : "Show diagram"}
              onClick={() => patch({ hidePlan: sample })}
            >
              {sample ? <EyeOff /> : <Eye />}
            </button>
          )
        )}
        <button
          title="Zoom out"
          disabled={zoom <= 1}
          onClick={() => {
            if (zoom <= 1.5) choose("pen");
            scale(zoom - 0.5);
          }}
        >
          <ZoomOut />
        </button>
        <button
          title="Zoom in"
          disabled={zoom >= 4}
          onClick={() => scale(zoom + 0.5)}
        >
          <ZoomIn />
        </button>
        {zoom > 1 && (
          <button
            title="Pan"
            aria-pressed={tool === "move"}
            onClick={() => choose("move")}
          >
            <Move />
          </button>
        )}
      </div>
    </div>
  );
}
