// Holding Ctrl shows every control that normally waits for hover, so nothing is hidden from people
// who don't know where to point. Sets `html.ctrl-held`; reveal.css does the rest.
import "./reveal.css";

const root = document.documentElement;
let timer = 0;
const hide = () => {
  clearTimeout(timer);
  root.classList.remove("ctrl-held");
};

window.addEventListener("keydown", (e) => {
  if (e.key === "Control") {
    // A short hold, so Ctrl+C and friends don't flash every control.
    if (!e.repeat && !root.classList.contains("ctrl-held"))
      timer = setTimeout(() => root.classList.add("ctrl-held"), 120);
  } else clearTimeout(timer);
});
window.addEventListener("keyup", (e) => e.key === "Control" && hide());
window.addEventListener("blur", hide);
document.addEventListener("visibilitychange", hide);
// Ctrl released outside the window: the next pointer move knows.
window.addEventListener(
  "pointermove",
  (e) => !e.ctrlKey && root.classList.contains("ctrl-held") && hide(),
  { passive: true },
);
