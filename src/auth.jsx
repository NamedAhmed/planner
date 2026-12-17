// auth.js = signing in. Same accounts as the To-do List (its Supabase project),
// reached the way the Watchlist does it: Google Identity Services renders the
// button on this page, and its ID token becomes a Supabase session through
// signInWithIdToken. Convex then trusts Supabase's access token.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const url = import.meta.env?.VITE_SUPABASE_URL;
const key = import.meta.env?.VITE_SUPABASE_KEY;
const clientId = import.meta.env?.VITE_GOOGLE_CLIENT_ID;

export const authEnabled = !!(url && key && clientId);

// supabase-js is big, so it loads after the first paint.
let client = null;
let loading = null;
export function supabase() {
  if (!authEnabled) return Promise.resolve(null);
  loading ??= import("@supabase/supabase-js").then(({ createClient }) => {
    client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "planner-auth" },
    });
    return client;
  });
  return loading;
}

/** Session state for ConvexProviderWithAuth. */
export function useSupabaseAuth() {
  const [state, setState] = useState({ isLoading: authEnabled, session: null });
  useEffect(() => {
    if (!authEnabled) return;
    let off = () => {};
    let live = true;
    supabase().then((sb) => {
      if (!live) return;
      sb.auth.getSession().then(({ data }) => live && setState({ isLoading: false, session: data.session }));
      const { data } = sb.auth.onAuthStateChange((_event, session) => {
        if (live) setState((s) => (s.session?.access_token === session?.access_token && !s.isLoading ? s : { isLoading: false, session }));
      });
      off = () => data.subscription.unsubscribe();
    });
    return () => { live = false; off(); };
  }, []);
  const signedIn = !!state.session;
  const fetchAccessToken = useCallback(async ({ forceRefreshToken }) => {
    const sb = await supabase();
    if (!sb) return null;
    if (forceRefreshToken) {
      const { data } = await sb.auth.refreshSession();
      return data.session?.access_token ?? null;
    }
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);
  return useMemo(() => ({ isLoading: state.isLoading, isAuthenticated: signedIn, fetchAccessToken }),
    [state.isLoading, signedIn, fetchAccessToken]);
}

export async function signOut() {
  const sb = await supabase();
  await sb?.auth.signOut();
}

function randomNonce() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.getElementById("gsi-client");
    if (!script) {
      script = document.createElement("script");
      script.id = "gsi-client";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => { script.remove(); reject(new Error("gsi")); }, { once: true });
  });
}

/** Google's own button. Nonce flow per Supabase's Google ID token docs. */
export function GoogleButton({ onError, width = 220 }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!authEnabled) return;
    let cancelled = false;
    (async () => {
      try {
        await loadGis();
        const raw = randomNonce();
        const hashed = await sha256Hex(raw);
        if (cancelled || !box.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          nonce: hashed,
          use_fedcm_for_prompt: true,
          callback: async ({ credential }) => {
            const sb = await supabase();
            const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: credential, nonce: raw });
            if (error) {
              console.error("[auth] signInWithIdToken failed:", error);
              onError?.("Couldn’t sign in with Google. Try again.");
            }
          },
        });
        const dark = document.documentElement.dataset.mode !== "light";
        window.google.accounts.id.renderButton(box.current, {
          type: "standard", theme: dark ? "filled_black" : "outline", size: "large",
          shape: "pill", text: "signin_with", logo_alignment: "left", width,
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [width, onError]);
  if (!authEnabled) return null;
  return (
    <div className="googlesignin">
      <div ref={box} />
      {failed && <button type="button" onClick={() => location.reload()}>Google sign-in unavailable. Retry</button>}
    </div>
  );
}
