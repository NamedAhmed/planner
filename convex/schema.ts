import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Only lightweight project summaries are sent to the home screen.
  directory: defineTable({
    project: v.string(),
    recipient: v.string(),
    name: v.string(),
    icon: v.string(),
    tint: v.string(),
  }).index("by_recipient", ["recipient"]).index("by_project", ["project"]),
  // The share id (uuid) remains the capability for guests.
  projects: defineTable({
    owner: v.optional(v.string()), // Supabase user id
    claim: v.optional(v.string()), // creator's private token, cleared once claimed
    shareId: v.string(),
    doc: v.any(),
    rev: v.number(),
  }).index("by_share", ["shareId"]),
  // Heartbeat rows. The client treats a row as gone after ~25s without a heartbeat.
  ink: defineTable({
    room: v.string(), page: v.string(), peerId: v.string(), strokeId: v.string(),
    points: v.string(), color: v.string(), seen: v.number(),
  }).index("by_page", ["room", "page", "peerId"]).index("by_seen", ["seen"]),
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
