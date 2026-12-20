// Endpoints for the To-do app: it makes Planner projects and shows their tasks.
// Every call needs a signed-in Supabase user who owns the project or was invited to it.
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { clampStamps, pruneDeleted } from "../src/sync/stamps.js";
import { mergeProjects } from "../src/sync/merge.js";
import { canAccess, isUuid, linkedDoc, taskView, withNewTask, withTask } from "../src/sync/link.js";
import { viewer } from "./users";
import { indexProject } from "./directory";

const MAX_BYTES = 900_000;

async function load(ctx: QueryCtx | MutationCtx, id: string) {
  if (!isUuid(id)) return null;
  return ctx.db.query("projects").withIndex("by_share", (q) => q.eq("shareId", id.toLowerCase())).unique();
}

async function allowed(ctx: QueryCtx | MutationCtx, id: string) {
  const user = await viewer(ctx);
  if (!user) throw new Error("Sign in to use Planner projects");
  const row = await load(ctx, id);
  if (!row || !canAccess(row, user)) throw new Error("Project not found");
  return row;
}

/** Write through the same merge as projects.save, so open Planner tabs keep their edits. */
async function write(ctx: MutationCtx, row: any, next: any) {
  const now = Date.now();
  const merged = pruneDeleted(mergeProjects(clampStamps(row.doc, now), clampStamps(next, now)), now);
  if (JSON.stringify(merged).length > MAX_BYTES) throw new Error("project too large");
  await ctx.db.patch(row._id, { doc: merged, rev: row.rev + 1 });
  return row.rev + 1;
}

const taskInput = v.object({ id: v.string(), title: v.string(), done: v.boolean() });

/** Make a Planner project owned by the caller. Safe to retry with the same id. */
export const create = mutation({
  args: { id: v.string(), name: v.string(), tasks: v.optional(v.array(taskInput)) },
  handler: async (ctx, { id, name, tasks }) => {
    const user = await viewer(ctx);
    if (!user) throw new Error("Sign in to make a Planner project");
    if (!isUuid(id)) throw new Error("bad project id");
    const shareId = id.toLowerCase();
    const row = await load(ctx, shareId);
    if (row) {
      if (row.owner !== user.id) throw new Error("Project not found");
      return { id: shareId, created: false };
    }
    const doc = linkedDoc(shareId, name, tasks ?? []);
    if (JSON.stringify(doc).length > MAX_BYTES) throw new Error("project too large");
    await ctx.db.insert("projects", { shareId, doc, rev: 1, owner: user.id });
    await indexProject(ctx, shareId, doc, user.id);
    return { id: shareId, created: true };
  },
});

/** A live, compact task list for one project. null when it is missing or not yours. */
export const tasks = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const user = await viewer(ctx);
    if (!user) return null;
    const row = await load(ctx, id);
    if (!row || !canAccess(row, user)) return null;
    return { id: row.shareId, rev: row.rev, ...taskView(row.doc) };
  },
});

/** Set one task's status: 0 to do, 1 doing, 2 done. */
export const setStatus = mutation({
  args: { id: v.string(), task: v.string(), status: v.number() },
  handler: async (ctx, { id, task, status }) => {
    if (![0, 1, 2].includes(status)) throw new Error("bad status");
    const row = await allowed(ctx, id);
    const next = withTask(row.doc, task, { status });
    if (!next) throw new Error("Task not found");
    return { rev: await write(ctx, row, next) };
  },
});

/** Add a task to a section (General when empty). */
export const addTask = mutation({
  args: { id: v.string(), task: v.string(), title: v.string(), section: v.optional(v.string()) },
  handler: async (ctx, { id, task, title, section }) => {
    if (!isUuid(task)) throw new Error("bad task id");
    const row = await allowed(ctx, id);
    if (row.doc.tasks?.some((t: any) => t?.id === task)) return { rev: row.rev };
    const next = withNewTask(row.doc, task.toLowerCase(), title, section);
    if (!next) throw new Error("Task needs a title");
    return { rev: await write(ctx, row, next) };
  },
});
