import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // One row per shared project. The share id (uuid) is the capability; there is no list query.
  projects: defineTable({
    shareId: v.string(),
    doc: v.any(),
    rev: v.number(),
  }).index("by_share", ["shareId"]),
  // Heartbeat rows. The client treats a row as gone after ~25s without a heartbeat.
  presence: defineTable({
    room: v.string(),
    peerId: v.string(),
    name: v.string(),
    color: v.string(),
    taskId: v.string(),
    seen: v.number(),
  })
    .index("by_room", ["room"])
    .index("by_room_peer", ["room", "peerId"]),
});
