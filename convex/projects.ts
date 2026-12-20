import { action, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { clampStamps, pruneDeleted } from "../src/sync/stamps.js";
import { mergeProjects } from "../src/sync/merge.js";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { canAccess, isUuid } from "../src/sync/link.js";
import { viewer } from "./users";
import { indexProject } from "./directory";

const MAX_BYTES = 900_000; // Convex documents are limited to 1 MiB

const bad = (id: string) => !id || id.length > 64;

/** Replace "cvx:<storageId>" strings (uploaded images) with a fetchable URL. */
async function resolveRefs(ctx: any, x: any): Promise<any> {
  if (typeof x === "string")
    return x.startsWith("cvx:") ? ((await ctx.storage.getUrl(x.slice(4))) ?? "") : x;
  if (Array.isArray(x)) return Promise.all(x.map((y) => resolveRefs(ctx, y)));
  if (x && typeof x === "object") {
    const out: any = {};
    for (const [k, y] of Object.entries(x)) out[k] = await resolveRefs(ctx, y);
    return out;
  }
  return x;
}

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    if (bad(id)) return null;
    const row = await ctx.db.query("projects").withIndex("by_share", (q) => q.eq("shareId", id)).unique();
    if (!row) return null;
    return { doc: await resolveRefs(ctx, row.doc), rev: row.rev, serverTime: Date.now() };
  },
});

export const save = mutation({
  args: { id: v.string(), doc: v.any(), claim: v.optional(v.string()) },
  handler: async (ctx, { id, doc, claim }) => {
    if (bad(id) || !doc || typeof doc !== "object" || Array.isArray(doc)) throw new Error("bad project");
    const row = await ctx.db.query("projects").withIndex("by_share", (q) => q.eq("shareId", id)).unique();
    // Merge on the server so concurrent writers never overwrite each other.
    const now = Date.now();
    const incoming = clampStamps({ ...doc, id }, now);
    const merged = pruneDeleted(row ? mergeProjects(clampStamps(row.doc, now), incoming) : incoming, now);
    if (JSON.stringify(merged).length > MAX_BYTES) throw new Error("project too large");
    const user = await viewer(ctx);
    // The creator's private token lets them claim a project they made before signing in.
    const claimed = !!row && !row.owner && !!user && !!claim && row.claim === claim;
    const owner = row ? row.owner ?? (claimed ? user!.id : undefined) : user?.id;
    // Only the owner or a signed-in member can invite by email. Drop other new
    // emails instead of failing the save, so a guest's edits still sync.
    const mayInvite = !!user && (!row || claimed || canAccess(row, user));
    if (!mayInvite) {
      const known = new Set((row?.doc.members || []).map((m: any) =>
        typeof m?.email === "string" ? m.email.trim().toLowerCase() : "").filter(Boolean));
      if (Array.isArray(merged.members)) merged.members = merged.members.map((m: any) => {
        const email = typeof m?.email === "string" ? m.email.trim().toLowerCase() : "";
        if (!email || known.has(email)) return m;
        const { email: _, ...rest } = m;
        return rest;
      });
    }
    if (!row) {
      const rev = 1;
      await ctx.db.insert("projects", { shareId: id, doc: merged, rev, owner, ...(claim ? { claim } : {}) });
      await indexProject(ctx, id, merged, owner);
      return { rev };
    }
    if (!claimed && JSON.stringify(merged) === JSON.stringify(row.doc)) return { rev: row.rev };
    await ctx.db.patch(row._id, { doc: merged, rev: row.rev + 1, ...(claimed ? { owner, claim: undefined } : {}) });
    await indexProject(ctx, id, merged, owner, claimed ? undefined : row.doc);
    return { rev: row.rev + 1 };
  },
});

export const exists = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => !!(await ctx.db.query("projects")
    .withIndex("by_share", q => q.eq("shareId", id)).first()),
});

// A signed upload URL cannot enforce the byte limit before storage.
export const upload = action({
  args: { id: v.string(), bytes: v.bytes(), type: v.string() },
  handler: async (ctx, { id, bytes, type }): Promise<Id<"_storage">> => {
    if (!isUuid(id) || !bytes.byteLength || bytes.byteLength > 4 * 1024 * 1024 ||
        !/^image\/(png|jpeg|gif|webp|avif)$/.test(type)) throw Error("Invalid image or size");
    if (!(await ctx.runQuery(internal.projects.exists, { id }))) throw Error("Unknown project");
    return ctx.storage.store(new Blob([bytes], { type }));
  },
});
