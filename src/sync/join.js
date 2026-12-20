import { convex, syncEnabled } from "./client.js";
import { sharedDoc } from "./merge.js";
import { api } from "../../convex/_generated/api.js";

const NAME_KEY = "planner-guest-name";
const ID_KEY = "planner-peer-id";
const COLORS = ["#ff6b6b", "#ffa94d", "#ffd43b", "#69db7c", "#38d9a9", "#4dabf7", "#9775fa", "#f783ac"];

export const isUuid = (s) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || "");

/** Project id from `?p=<id>`, or null. */
export function parseJoinId(search = globalThis.location?.search || "") {
  const id = new URLSearchParams(search).get("p");
  return isUuid(id) ? id.toLowerCase() : null;
}

export const shareUrl = (id, loc = globalThis.location) =>
  `${loc.origin}${loc.pathname}?p=${id}`;

export function getGuest(storage = globalThis.localStorage) {
  let id = storage.getItem(ID_KEY);
  if (!id) { id = crypto.randomUUID(); storage.setItem(ID_KEY, id); }
  let name = storage.getItem(NAME_KEY) || "";
  const color = COLORS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];
  return { id, name, color };
}
export const setGuestName = (name, storage = globalThis.localStorage) =>
  storage.setItem(NAME_KEY, String(name || "").trim().slice(0, 40));

/** Fetch a shared doc. Resolves to { id, data, rev } or null (not found / sync off / offline). */
export async function fetchProject(id) {
  if (!syncEnabled || !isUuid(id)) return null;
  try {
    const row = await convex.query(api.projects.get, { id });
    return row ? { id, data: { ...sharedDoc(row.doc), id }, rev: row.rev } : null;
  } catch {
    return null;
  }
}

/** Read `?p=` from the URL and fetch it. Resolves to the project doc or null. */
export async function joinFromUrl(search) {
  const id = parseJoinId(search);
  if (!id) return null;
  const row = await fetchProject(id);
  return row ? row.data : null;
}

/** Guest as a project member (same id every time, so re-joining never duplicates). */
export function guestMember(name) {
  const g = getGuest();
  return { id: g.id, name: String(name || g.name).trim() || "Guest", color: g.color };
}

// A private token proves this browser created the project, so signing in later
// can claim it. Never stored in the shared doc.
const CLAIMS = "planner-claims";
function claims() {
  try { return JSON.parse(localStorage[CLAIMS] || "{}"); } catch { return {}; }
}
export function claimFor(id) {
  return claims()[id];
}
export function makeClaim(id) {
  const all = claims();
  if (!all[id]) {
    all[id] = crypto.randomUUID();
    try { localStorage[CLAIMS] = JSON.stringify(all); } catch { /* storage full */ }
  }
  return all[id];
}
