import { download } from "./transfer.js";

export function arrowPoints(ax, ay, bx, by) {
  const angle = Math.atan2(by - ay, bx - ax);
  const length = Math.min(22, Math.hypot(bx - ax, by - ay) / 2);
  const wing = (delta) => [
    Math.round(bx - length * Math.cos(angle + delta)),
    Math.round(by - length * Math.sin(angle + delta)),
  ];
  return [[ax, ay], [bx, by], wing(-0.5), [bx, by], wing(0.5)].join(" ");
}
function dataURI(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
export async function exportSketch(el, name) {
  const copy = el.cloneNode(true);
  // SVGs decoded as images don't inherit the project's theme.
  const originals = el.querySelectorAll("*");
  copy.querySelectorAll("*").forEach((node, i) => {
    const style = getComputedStyle(originals[i]);
    for (const key of ["fill", "stroke"]) {
      if (node.hasAttribute(key)) node.setAttribute(key, style[key]);
    }
  });
  copy.querySelectorAll("[data-editor]").forEach((node) => node.remove());
  const bounds = el.querySelector("[data-artwork]").getBBox();
  const left = Math.min(0, bounds.x - 12),
    top = Math.min(0, bounds.y - 12);
  const width = Math.max(900, bounds.x + bounds.width + 12) - left,
    height = Math.max(460, bounds.y + bounds.height + 12) - top;
  const scale = Math.min(2, 4096 / width, 4096 / height);
  copy.setAttribute("viewBox", [left, top, width, height].join(" "));
  copy.setAttribute("width", Math.ceil(width * scale));
  copy.setAttribute("height", Math.ceil(height * scale));
  copy.removeAttribute("style");
  copy.setAttribute("font-family", "system-ui, sans-serif");
  await Promise.all(Array.from(copy.querySelectorAll("image"), async (image) => {
    try {
      const response = await fetch(image.getAttribute("href"));
      if (!response.ok) throw new Error("Image unavailable");
      image.setAttribute("href", await dataURI(await response.blob()));
    } catch (error) {
      if (!image.hasAttribute("data-avatar")) throw error;
      image.remove();
    }
  }));
  const img = new Image();
  img.src = await dataURI(
    new Blob([new XMLSerializer().serializeToString(copy)], {
      type: "image/svg+xml",
    }),
  );
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const context = canvas.getContext("2d");
  context.fillStyle = getComputedStyle(el.parentElement).backgroundColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(img, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve));
  if (!blob) throw new Error("Could not encode image");
  download(name + " whiteboard.png", blob);
}
