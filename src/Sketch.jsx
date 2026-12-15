import React, { useRef, useState, useEffect } from "react";
import {
  ImagePlus,
  PenLine,
  Undo2,
  Redo2,
  Trash2,
  ZoomIn,
  ZoomOut,
  Square,
  Move,
  ArrowUpRight,
  Minus,
  Type,
  Eraser,
  Download,
  Check,
  X,
} from "lucide-react";

import { arrowPoints, exportSketch } from "./drawing";
import { reference } from "./localFiles";
export default function Sketch({ p, patch, say, hint = "Sketch an idea, or drop an image" }) {
  const [src, setSrc] = useState(""),
    [revision, reload] = useState(0),
    [color, ink] = useState("#ffcd78"),
    [tool, choose] = useState("pen"),
    [live, draw] = useState(""),
    [label, place] = useState(null),
    [past, record] = useState([]),
    [redo, saveRedo] = useState([]),
    [zoom, scale] = useState(1);
  const svg = useRef(null),
    file = useRef(null),
    drawing = useRef(null);
  const colors = p.lines.map((_, i) => p.inkColors?.[i] || "#82cfff");
  const labels = p.sketchLabels || [];
  const current = { lines: p.lines, inkColors: colors, sketchLabels: labels };
  const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#82cfff");
  useEffect(() => {
    const clear = () => {
      record([]);
      saveRedo([]);
      place(null);
    };
    window.addEventListener("storage", clear);
    return () => window.removeEventListener("storage", clear);
  }, []);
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
  useEffect(() => {
    const refresh = (e) => {
      if (e.detail === p.id) reload((r) => r + 1);
    };
    window.addEventListener("planner-reference", refresh);
    return () => window.removeEventListener("planner-reference", refresh);
  }, [p.id]);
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
    if (tool === "erase") {
      const nodes = svg.current.querySelectorAll(
        "polyline[data-line],text[data-label]",
      );
      const [x, y] = coords(e);
      for (const node of Array.from(nodes).reverse()) {
        if (node.hasAttribute("data-label")) {
          const box = node.getBBox();
          if (
            x >= box.x &&
            x <= box.x + box.width &&
            y >= box.y &&
            y <= box.y + box.height
          ) {
            commit({
              sketchLabels: labels.filter(
                (_, i) => i !== Number(node.dataset.label),
              ),
            });
            break;
          }
        } else {
          const index = Number(node.dataset.line);
          if (
            node.isPointInStroke(new DOMPoint(x, y)) ||
            [0, 6, -6].some((dx) =>
              [0, 6, -6].some((dy) =>
                node.isPointInStroke(new DOMPoint(x + dx, y + dy)),
              ),
            )
          ) {
            commit({
              lines: p.lines.filter((_, i) => i !== index),
              inkColors: colors.filter((_, i) => i !== index),
            });
            break;
          }
        }
      }
      return;
    }
    if (tool === "text") {
      const [x, y] = coords(e);
      const index = e.target.hasAttribute("data-label")
        ? Number(e.target.dataset.label)
        : -1;
      place(index === -1 ? { x, y, index } : { ...labels[index], index });
      return;
    }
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
    else if (tool === "arrow") d.line = arrowPoints(d.x, d.y, x, y);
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
    commit({ lines: [...p.lines, d.line], inkColors: [...colors, color] });
  }
  function commit(change) {
    record((history) => [...history.slice(-49), current]);
    saveRedo([]);
    patch(change);
  }
  function undo() {
    if (!past.length && !p.lines.length && !labels.length) return;
    saveRedo([...redo, current]);
    patch(
      past.at(-1) ||
        (p.lines.length
          ? { lines: p.lines.slice(0, -1), inkColors: colors.slice(0, -1) }
          : { sketchLabels: labels.slice(0, -1) }),
    );
    record(past.slice(0, -1));
  }
  function restore() {
    if (!redo.length) return;
    record([...past, current]);
    patch(redo.at(-1));
    saveRedo(redo.slice(0, -1));
  }
  return (
    <div
      className="sketchpad"
      onKeyDown={(e) => {
        if (e.target.matches("input")) return;
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          e.stopPropagation();
          if (e.shiftKey) restore();
          else undo();
        }
      }}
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
              data-line={i}
              points={line}
              fill="none"
              stroke={/^#[0-9a-f]{6}$/i.test(colors[i]) ? colors[i] : "#82cfff"}
              strokeWidth="5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {labels.map((a, i) => (
            <text
              key={i}
              data-label={i}
              x={a.x}
              y={a.y}
              fill={hex(a.color)}
              fontSize={26}
              fontWeight="500"
            >
              {a.text}
            </text>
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
        {!src && !p.lines.length && !labels.length && !live && (
          <span>{hint}</span>
        )}
      </div>
      {label ? (
        <form
          className="inline sketchlabel"
          key={label.x + "-" + label.y}
          onSubmit={(e) => {
            e.preventDefault();
            const text = e.target.elements.label.value.trim();
            if (!text) return;
            const next = {
              text,
              x: label.x,
              y: label.y,
              color: label.color || color,
            };
            commit({
              sketchLabels:
                label.index === -1
                  ? [...labels, next]
                  : labels.map((a, i) => (i === label.index ? next : a)),
            });
            place(null);
          }}
        >
          <input
            name="label"
            placeholder="Label"
            aria-label="Whiteboard label"
            defaultValue={label.text || ""}
            autoFocus
            required
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                place(null);
              }
            }}
          />
          <button title="Save label">
            <Check />
          </button>
          <button
            type="button"
            title="Cancel label"
            onClick={() => place(null)}
          >
            <X />
          </button>
        </form>
      ) : (
        <div className="drawtools">
          {[
            [PenLine, "pen", "Draw"],
            [Minus, "line", "Straight line"],
            [Square, "box", "Rectangle"],
            [ArrowUpRight, "arrow", "Arrow"],
            [Type, "text", "Text label"],
            [Eraser, "erase", "Erase object"],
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
          <button
            title="Undo stroke"
            disabled={!past.length && !p.lines.length && !labels.length}
            onClick={undo}
          >
            <Undo2 />
          </button>
          <button title="Redo stroke" disabled={!redo.length} onClick={restore}>
            <Redo2 />
          </button>
          <div className="spacer" />
          <button
            title="Download whiteboard"
            onClick={async () => {
              try {
                await exportSketch(svg.current, p.name);
              } catch {
                say("Couldn’t export this drawing.");
              }
            }}
          >
            <Download />
          </button>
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
          {src && (
            <button title="Remove reference" onClick={() => load(null)}>
              <Trash2 />
            </button>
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
      )}
    </div>
  );
}
