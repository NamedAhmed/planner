import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { clampStamps, pruneDeleted } from "../src/sync/stamps.js";
import { mergeProjects } from "../src/sync/merge.js";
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
  args: { id: v.string(), doc: v.any() },
  handler: async (ctx, { id, doc }) => {
    if (bad(id) || !doc || typeof doc !== "object" || Array.isArray(doc)) throw new Error("bad project");
    const row = await ctx.db.query("projects").withIndex("by_share", (q) => q.eq("shareId", id)).unique();
    // Merge on the server so concurrent writers never overwrite each other.
    const now = Date.now();
    const incoming = clampStamps({ ...doc, id }, now);
    const merged = pruneDeleted(row ? mergeProjects(clampStamps(row.doc, now), incoming) : incoming, now);
    if (JSON.stringify(merged).length > MAX_BYTES) throw new Error("project too large");
    if (!row) {
      const rev = 1;
      const owner = (await viewer(ctx))?.id;
      await ctx.db.insert("projects", { shareId: id, doc: merged, rev, owner });
      await indexProject(ctx, id, merged, owner);
      return { rev };
    }
    // A project made before signing in becomes the signer's on their first save.
    const claim = row.owner ? undefined : (await viewer(ctx))?.id;
    if (!claim && JSON.stringify(merged) === JSON.stringify(row.doc)) return { rev: row.rev };
    await ctx.db.patch(row._id, { doc: merged, rev: row.rev + 1, ...(claim ? { owner: claim } : {}) });
    await indexProject(ctx, id, merged, row.owner ?? claim, claim ? undefined : row.doc);
    return { rev: row.rev + 1 };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => ctx.storage.generateUploadUrl(),
});
