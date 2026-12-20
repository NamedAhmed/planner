import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const page = { room: v.string(), page: v.string() };

export const sample = mutation({
  args: { ...page, peerId: v.string(), strokeId: v.string(), color: v.string(), points: v.string() },
  handler: async (ctx, a) => {
    if ([a.room, a.page, a.peerId, a.strokeId, a.color].some(s => !s || s.length > 64)
      || a.points.length > 16384 || /[^0-9., e+-]/i.test(a.points)) throw Error("Invalid stroke");
    const row = await ctx.db.query("ink").withIndex("by_page", q =>
      q.eq("room", a.room).eq("page", a.page).eq("peerId", a.peerId)).unique();
    if (!a.points) {
      if (row?.strokeId === a.strokeId) await ctx.db.delete(row._id);
      return;
    }
    const data = { ...a, seen: Date.now() };
    if (row) await ctx.db.replace(row._id, data);
    else await ctx.db.insert("ink", data);
    if (!row) {
      const expired = await ctx.db.query("ink").withIndex("by_seen", q => q.lt("seen", data.seen - 15000)).take(10);
      for (const old of expired) await ctx.db.delete(old._id);
    }
  },
});

export const list = query({
  args: page,
  handler: (ctx, a) => ctx.db.query("ink").withIndex("by_page", q =>
    q.eq("room", a.room).eq("page", a.page)).take(50),
});
