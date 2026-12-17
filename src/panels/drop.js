import { localFiles, reference } from "../localFiles.js";
import { uid } from "../model.js";
import { pagesOf } from "./docModel.js";
import { boardPoint, placeItems } from "./boardModel.js";
import { safeURL } from "./urls.js";
import { fileKey } from "./assets.jsx";

export const mime = "application/x-planner+json";
export const imageType = /^image\/(jpeg|png|webp|gif|avif)$/;
export function startDrag(e, payload) {
  e.dataTransfer.effectAllowed = "copy";
  e.dataTransfer.setData(mime, JSON.stringify(payload));
}
export function emit(type, e, payload) {
  window.dispatchEvent(new CustomEvent("planner:" + type, {
    detail: { payload, x: e.clientX, y: e.clientY },
  }));
}

export function readDrag(dt) {
  const raw = dt.getData(mime);
  if (raw) return [JSON.parse(raw)];
  if (dt.files.length) return Array.from(dt.files, (file) => ({ kind: "file", file }));
  const url = safeURL(dt.getData("text/uri-list"));
  if (url) return [{ kind: "link", url }];
  const title = dt.getData("text/plain");
  return title ? [{ kind: "text", title }] : [];
}

const accepts = {
  sketch: ["task", "image", "file", "text", "link"],
  doc: ["task", "image", "file", "text", "link"],
  diagram: ["task", "image", "file"],
  files: ["image", "file", "link"],
};
export const canDrop = (id, payload) =>
  !!accepts[id] && (!payload || accepts[id].includes(payload.kind));

async function getFile(project, payload) {
  if (payload.file instanceof File) return payload.file;
  if (payload.ref || payload.legacy) {
    const blob = await reference(fileKey(project, payload));
    if (blob) return new File([blob], payload.name || "Image", { type: blob.type });
  }
  if (payload.kind === "image" && /^(blob:|data:image\/|https:\/\/)/.test(payload.src)) {
    const response = await fetch(payload.src, { credentials: "omit" });
    const blob = await response.blob();
    if (response.ok && imageType.test(blob.type))
      return new File([blob], payload.name || "Image", { type: blob.type });
  }
  const row = (await localFiles(project)).find((f) => f.id === payload.id);
  if (!row) throw new Error("File unavailable on this device");
  return row.file;
}

async function assetFor(project, payload) {
  if (payload.kind === "task") return { kind: "task", taskId: payload.id, title: payload.title };
  if (payload.kind === "text") return { kind: "text", text: payload.title, color: "#eeeeee" };
  if (payload.kind === "link") {
    const url = safeURL(payload.url);
    if (!url) throw new Error("Use an HTTPS link");
    return { kind: "link", url, name: payload.title || url };
  }
  const file = await getFile(project, payload);
  const asset = { kind: "file", name: file.name, ref: payload.ref || uid() };
  if (imageType.test(file.type)) {
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
      await image.decode();
      asset.kind = "image";
      asset.ratio = image.naturalHeight / image.naturalWidth;
    } finally {
      URL.revokeObjectURL(image.src);
    }
  }
  if (!payload.ref) await reference(fileKey(project, asset), file);
  return asset;
}

export function dropPoint(target, x, y) {
  const svg = target.querySelector(".drawingview svg");
  if (svg) return boardPoint(svg, x, y);
  const canvas = target.querySelector(".diagram .canvas");
  if (canvas) {
    const rect = canvas.getBoundingClientRect(), k = Number(canvas.dataset.k) || 1;
    return { x: Math.round((x - rect.left) / k - 92), y: Math.round((y - rect.top) / k - 22) };
  }
}

export async function prepareDrop(project, id, payloads) {
  if (id === "files") {
    // Files land in local storage; links come back to be saved on the project.
    const files = await Promise.all(payloads.filter((a) => a.kind !== "link").map((a) => getFile(project, a)));
    if (files.length) {
      await localFiles(project, "add", files);
      window.dispatchEvent(new CustomEvent("planner:files", { detail: project }));
    }
    return Promise.all(payloads.filter((a) => a.kind === "link").map((a) => assetFor(project, a)));
  }
  return Promise.all(payloads.map((a) => assetFor(project, a)));
}

export function receive(p, id, assets, point) {
  if (id === "sketch") return placeItems(p, assets, point);
  if (id === "files") {
    const have = new Set((p.bookmarks || []).map((b) => b.url));
    const fresh = assets.filter((a) => a.kind === "link" && !have.has(a.url));
    return fresh.length ? { bookmarks: [...(p.bookmarks || []), ...fresh.map((a) => ({ id: uid(), name: a.name, url: a.url, added: Date.now() }))] } : {};
  }
  if (id === "doc") {
    const pages = pagesOf(p);
    const page = pages.find((a) => a.id === p.activeDoc) || pages[0];
    const attached = assets.map((a) => ({ ...a, id: uid() }));
    return { pages: pages.map((a) => a !== page ? a : {
      ...page, attachments: [...(page.attachments || []), ...attached],
    }) };
  }
  if (id === "diagram") {
    const diagramAssets = [...(p.diagramAssets || [])];
    const positions = { ...p.nodePositions };
    let focus;
    for (const a of assets) {
      if (a.kind === "task") {
        if (!p.tasks.some((t) => t.id === a.taskId)) throw new Error("Task unavailable");
        focus = a.taskId;
      } else {
        focus = uid();
        diagramAssets.push({ ...a, id: focus, title: a.name });
      }
      if (point) {
        positions[focus] = point;
        point = { ...point, y: point.y + 54 };
      }
    }
    return { diagramAssets, nodePositions: positions, diagramFocus: focus };
  }
  return {};
}
