import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";

export type Viewer = { id: string; email: string; name: string; image?: string };

/** The signed-in person, from the Supabase token. Supabase requires email confirmation (mailer_autoconfirm=false). */
export async function viewer(ctx: { auth: QueryCtx["auth"] }): Promise<Viewer | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.emailVerified === false || identity.email_verified === false) return null;
  const raw = identity as Record<string, unknown>;
  const email = typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "";
  if (!email) return null;
  const nested = raw.user_metadata && typeof raw.user_metadata === "object" ? raw.user_metadata as Record<string, unknown> : {};
  const meta = (key: string) => {
    const value = raw["user_metadata." + key] ?? nested[key];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  };
  const image = meta("avatar_url") ?? meta("picture");
  return {
    id: identity.subject,
    email,
    name: meta("full_name") ?? meta("name") ?? email.split("@")[0],
    ...(image?.startsWith("https://") ? { image } : {}),
  };
}

export const current = query({
  args: {},
  handler: (ctx) => viewer(ctx),
});
