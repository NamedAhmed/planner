// Document Picture-in-Picture helpers for popped-out panels. The panel keeps
// rendering in this React tree through a portal; this file only prepares the
// window: styles, theme attributes and pointer plumbing.

let pipDown = false;
/** True while a pointer is pressed inside a Picture-in-Picture window. */
export const pipPointerDown = () => pipDown;

export const canPip = () =>
  typeof window !== "undefined" && "documentPictureInPicture" in window && window.isSecureContext;

/** The open Picture-in-Picture window, if any (the browser allows one). */
export const openPipWindow = () => (canPip() ? window.documentPictureInPicture.window : null);

/** Must run inside a click handler: the browser needs the user's gesture. */
export function requestPip(width, height) {
  return window.documentPictureInPicture.requestWindow({
    width: Math.round(Math.max(320, Math.min(width, 1200))),
    height: Math.round(Math.max(240, Math.min(height, 900))),
  });
}

function copyAttributes(from, to) {
  for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
  for (const { name, value } of from.attributes) if (to.getAttribute(name) !== value) to.setAttribute(name, value);
}

function cloneStyle(node, doc) {
  if (node.tagName === "STYLE") {
    const s = doc.createElement("style");
    s.textContent = node.textContent;
    return s;
  }
  if (node.tagName === "LINK" && node.rel === "stylesheet") {
    const l = doc.createElement("link");
    l.rel = "stylesheet";
    l.href = node.href;
    return l;
  }
  return null;
}

/**
 * Copy every stylesheet and the <html> attributes (theme, appearance vars)
 * into `win`, and keep them in step. Pointer moves and releases are forwarded
 * to this window so drags inside the panel finish, and `document.elementFromPoint`
 * answers from the Picture-in-Picture document while its pointer is down.
 * Returns a cleanup function.
 */
export function mirrorInto(win) {
  const doc = win.document;
  const copies = new Map();
  const sync = () => {
    for (const node of document.head.querySelectorAll("style, link[rel=stylesheet]")) {
      if (copies.has(node)) {
        const copy = copies.get(node);
        if (node.tagName === "STYLE" && copy.textContent !== node.textContent) copy.textContent = node.textContent;
        continue;
      }
      const copy = cloneStyle(node, doc);
      if (copy) { doc.head.append(copy); copies.set(node, copy); }
    }
    for (const [node, copy] of copies) if (!node.isConnected) { copy.remove(); copies.delete(node); }
  };
  sync();
  copyAttributes(document.documentElement, doc.documentElement);
  doc.body.className = document.body.className;
  const heads = new MutationObserver(sync);
  heads.observe(document.head, { childList: true, subtree: true, characterData: true });
  const html = new MutationObserver(() => copyAttributes(document.documentElement, doc.documentElement));
  html.observe(document.documentElement, { attributes: true });

  const native = Document.prototype.elementFromPoint;
  const release = () => {
    if (!pipDown) return;
    pipDown = false;
    if (document.elementFromPoint !== native) delete document.elementFromPoint;
  };
  const down = () => {
    pipDown = true;
    document.elementFromPoint = (x, y) => doc.elementFromPoint(x, y);
  };
  const forward = (e) => {
    try {
      window.dispatchEvent(new PointerEvent(e.type, e));
    } catch {
      /* a listener in the main window threw; the panel keeps working */
    }
    if (e.type !== "pointermove") setTimeout(release);
  };
  const keys = (e) => {
    // Ctrl reveal works in the popped window too.
    if (e.key === "Control" || e.key === "Meta") doc.documentElement.classList.toggle("ctrl-held", e.type === "keydown");
  };
  const listeners = [
    ["pointerdown", down, true], ["pointermove", forward], ["pointerup", forward], ["pointercancel", forward],
    ["blur", release], ["keydown", keys], ["keyup", keys],
  ];
  listeners.forEach(([type, fn, capture]) => win.addEventListener(type, fn, capture));
  return () => {
    heads.disconnect();
    html.disconnect();
    release();
    listeners.forEach(([type, fn, capture]) => win.removeEventListener(type, fn, capture));
  };
}

/** Inline CSS variables set on `el`'s ancestors (project tint, canvas...), innermost first. */
export function inheritedVars(el) {
  const vars = {};
  for (let n = el?.parentElement; n && n !== document.documentElement; n = n.parentElement)
    for (const name of n.style || [])
      if (name.startsWith("--") && !(name in vars)) vars[name] = n.style.getPropertyValue(name);
  return vars;
}
