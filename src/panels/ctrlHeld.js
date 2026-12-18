// `html.ctrl-held` while Ctrl (or Cmd) is down: quiet controls reveal in place.
// Another module may install the same listener; the flag keeps this one single.
if (typeof window !== "undefined" && !window.__plannerCtrlHeld) {
  window.__plannerCtrlHeld = true;
  const root = document.documentElement;
  const set = (on) => root.classList.toggle("ctrl-held", on);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Control" || e.key === "Meta") set(true);
    else if (!(e.ctrlKey || e.metaKey)) set(false);
  });
  window.addEventListener("keyup", (e) => { if (e.key === "Control" || e.key === "Meta") set(false); });
  // Releasing Ctrl in another window never sends keyup here.
  window.addEventListener("blur", () => set(false));
  document.addEventListener("visibilitychange", () => set(false));
  window.addEventListener("pointermove", (e) => { if (!(e.ctrlKey || e.metaKey)) set(false); }, { passive: true });
}
