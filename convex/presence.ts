import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const STALE = 5 * 60_000;

export const heartbeat = mutation({
  args: { room: v.string(), peerId: v.string(), name: v.string(), color: v.string(), taskId: v.string() },
  handler: async (ctx, a) => {
    if (!a.room || !a.peerId || a.room.length > 64 || a.peerId.length > 64 ||
        a.color.length > 32 || a.taskId.length > 128) throw Error("Invalid presence");
    const now = Date.now();
    const row = await ctx.db
      .query("presence")
      .withIndex("by_room_peer", (q) => q.eq("room", a.room).eq("peerId", a.peerId))
      .unique();
    const data = { ...a, name: a.name.slice(0, 40), seen: now };
    if (row) await ctx.db.patch(row._id, data);
    else await ctx.db.insert("presence", data);
    // drop long-dead rows in this room
    const old = await ctx.db.query("presence").withIndex("by_room", (q) => q.eq("room", a.room)).take(50);
    for (const r of old) if (r.seen < now - STALE) await ctx.db.delete(r._id);
  },
});

export const leave = mutation({
  args: { room: v.string(), peerId: v.string() },
  handler: async (ctx, a) => {
    const row = await ctx.db
      .query("presence")
      .withIndex("by_room_peer", (q) => q.eq("room", a.room).eq("peerId", a.peerId))
      .unique();
    if (row) await ctx.db.delete(row._id);
  },
});

export const list = query({
  args: { room: v.string() },
  handler: async (ctx, { room }) =>
    (await ctx.db.query("presence").withIndex("by_room", (q) => q.eq("room", room)).take(50)).map(
      ({ peerId, name, color, taskId, seen }) => ({ id: peerId, name, color, taskId, seen }),
    ),
});
