import React, { useEffect, useState } from "react";
import { reference } from "../localFiles.js";
import { download } from "../transfer.js";

// Store only the local reference id in the shared project.
export const fileKey = (project, asset) => asset.legacy ? project : project + "/" + asset.ref;

export function useAsset(project, asset) {
  const [url, set] = useState("");
  const key = asset && fileKey(project, asset);
  useEffect(() => {
    let live = true, src;
    set("");
    if (!key) return;
    reference(key).then((blob) => {
      if (live && blob) set(src = URL.createObjectURL(blob));
    }).catch(() => {});
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [key]);
  return url;
}

export function AssetImage({ project, asset }) {
  const url = useAsset(project, asset);
  return url ? <img draggable={false} src={url} alt={asset.name} /> : <span>{asset.name}</span>;
}

export async function openAsset(project, asset, say) {
  const file = await reference(fileKey(project, asset)).catch(() => null);
  if (!file) return say("File unavailable on this device");
  download(asset.name, file);
}

export function showTask(id) {
  const el = document.querySelector('[data-task="' + CSS.escape(id) + '"]');
  el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  el?.classList.add("flash");
  setTimeout(() => el?.classList.remove("flash"), 1200);
}
