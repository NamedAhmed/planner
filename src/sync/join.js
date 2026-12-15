import { supabase, syncEnabled } from "./client.js";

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

/** Fetch a shared doc. Resolves to { id, data, rev } or null (not found / sync off). */
export async function fetchProject(id) {
  if (!syncEnabled || !isUuid(id)) return null;
  const { data, error } = await supabase.rpc("get_project", { p_id: id });
  if (error || !data) return null;
  return { id: data.id, data: { ...data.data, id: data.id }, rev: data.rev };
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
