// Shared motion presets (motion.dev). Every animated thing in the app picks one of these,
// so moves, pops and reveals feel like one system. Springs keep velocity when interrupted.
import { useSyncExternalStore } from "react";

/** Things that travel: cards between lanes, tabs, the active pill. */
export const move = { type: "spring", visualDuration: 0.32, bounce: 0.12 };
/** Short and decisive: menus, popovers, the drag ghost settling. No overshoot. */
export const snap = { type: "spring", visualDuration: 0.2, bounce: 0 };
/** Sizes: card details, the Completed list, lane heights. No overshoot, or text would bob. */
export const size = { type: "spring", visualDuration: 0.3, bounce: 0 };
/** Small pops: the check mark, a count changing. */
export const pop = { type: "spring", visualDuration: 0.24, bounce: 0.25 };
/** Fades that carry no motion, quick and eased out. */
export const fade = { duration: 0.16, ease: [0.23, 1, 0.32, 1] };
/** Exits are faster than entrances. */
export const leave = { duration: 0.12, ease: [0.23, 1, 0.32, 1] };
/** Press feedback for buttons drawn with motion. CSS buttons use `:active` in app.css. */
export const tap = { scale: 0.94 };

const root = typeof document !== "undefined" ? document.documentElement : null;
const media =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: reduce)")
    : null;

/** True when the OS asks for less motion or Appearance has "Reduce motion" on. */
export const calm = () =>
  !!media?.matches || root?.dataset.motion === "reduce";

function subscribe(fn) {
  media?.addEventListener("change", fn);
  const watch = root && new MutationObserver(fn);
  watch?.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
  return () => {
    media?.removeEventListener("change", fn);
    watch?.disconnect();
  };
}

/** Live `calm()` for components: re-renders when either setting changes. */
export const useCalm = () => useSyncExternalStore(subscribe, calm, () => false);

/** Value for `<MotionConfig reducedMotion>` that honours both the OS and Appearance. */
export const useReduced = () => (useCalm() ? "always" : "user");
