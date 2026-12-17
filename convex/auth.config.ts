import type { AuthConfig } from "convex/server";

// Sign-in is Supabase Auth (the same accounts as the To-do List), reached with
// Google Identity Services like the Watchlist. Convex checks Supabase's
// access token against its public keys.
const supabase = "https://yjmdjpzowfxieobwenlx.supabase.co/auth/v1";

export default {
  providers: [
    {
      type: "customJwt",
      applicationID: "authenticated",
      issuer: supabase,
      jwks: supabase + "/.well-known/jwks.json",
      algorithm: "ES256",
    },
  ],
} satisfies AuthConfig;
