import { getAuthUserId } from "@convex-dev/auth/server";
import type { MutationCtx } from "./_generated/server";
import { query } from "./_generated/server";

function listing(doc: any) {
  const emails = new Set<string>();
  if (Array.isArray(doc.members)) {
    for (const member of doc.members) {
      const email = member?.email;
      if (typeof email === "string" && email.length <= 254 && email.includes("@"))
        emails.add(email.trim().toLowerCase());
    }
  }
  return {
    emails: [...emails].sort(),
    name: typeof doc.name === "string" ? doc.name.slice(0, 80) : "Untitled",
    icon: typeof doc.icon === "string" ? doc.icon.slice(0, 48) : "Folder",
    tint: typeof doc.tint === "string" ? doc.tint.slice(0, 7) : "",
    archived: !!doc.archived,
  };
}

// Keep membership changes atomic with saves, without indexing task edits.
export async function indexProject(
  ctx: MutationCtx, project: string, doc: any, owner?: string, previous?: any,
) {
  const next = listing(doc);
  if (previous && JSON.stringify(next) === JSON.stringify(listing(previous))) return;
  const recipients = new Set(next.emails.map((email) => "email:" + email));
  if (owner) recipients.add("user:" + owner);
  if (next.archived) recipients.clear();
  const { name, icon, tint } = next;
  const rows = await ctx.db.query("directory").withIndex("by_project", q => q.eq("project", project)).collect();
  for (const row of rows) {
    if (!recipients.delete(row.recipient)) await ctx.db.delete(row._id);
    else if (row.name !== name || row.icon !== icon || row.tint !== tint)
      await ctx.db.patch(row._id, { name, icon, tint });
  }
  for (const recipient of recipients) {
    await ctx.db.insert("directory", { project, recipient, name, icon, tint });
  }
}

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    const user = id && await ctx.db.get("users", id);
    if (!user) return [];
    const find = (recipient: string) => ctx.db.query("directory")
      .withIndex("by_recipient", q => q.eq("recipient", recipient)).collect();
    const own = await find("user:" + id);
    const shared = await find("email:" + user.email);
    const owned = new Set(own.map(row => row.project));
    return [...own, ...shared.filter(row => !owned.has(row.project))]
      .map(({ project, name, icon, tint }) => ({ id: project, name, icon, tint, shared: !owned.has(project) }));
  },
});
