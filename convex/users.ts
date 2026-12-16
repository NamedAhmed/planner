import { getAuthUserId } from "@convex-dev/auth/server";
import { vGoogleProfile, type GoogleProfile } from "@convex-dev/auth/methods/google/server";
import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";

const method = v.object({ name: v.literal("google"), profile: vGoogleProfile });

function verifiedProfile(profile: GoogleProfile) {
  if (!profile.emailVerified || !profile.email) throw new Error("Verified email required");
  const email = profile.email.trim().toLowerCase();
  return { email, name: profile.name?.trim() || email.split("@")[0] };
}

export const createUser = internalMutation({
  args: { method },
  returns: v.id("users"),
  handler: (ctx, { method }) => ctx.db.insert("users", verifiedProfile(method.profile)),
});

export const refreshProfile = internalMutation({
  args: { userId: v.id("users"), method },
  handler: (ctx, { userId, method }) => ctx.db.patch(userId, verifiedProfile(method.profile)),
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    const user = id && await ctx.db.get("users", id);
    return user && { id, email: user.email, name: user.name };
  },
});
