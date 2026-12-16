import { ConvexReactClient } from "convex/react";

const url = import.meta.env?.VITE_CONVEX_URL;

export const syncEnabled = !!url;

/** null when VITE_CONVEX_URL is missing: the app stays local and offline-first. */
export const convex = syncEnabled ? new ConvexReactClient(url) : null;
