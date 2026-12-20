// Appearance: one stored object per user, applied to <html> as data-* attributes and CSS vars.
// Other code only reads the vars (--done, --doing, --accent, --glass-*, --rs, --fs, --font-*).
// The themes are the to-do list's themes (same names, colours and fonts), plus Black (Black and T3 merged)
// and System. Their colours live in themes.css.
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/lora/wght.css";
import "@fontsource/dm-serif-display/latin-400-italic.css";
import "@fontsource-variable/dm-sans/wght.css";

export const themes = {
  ember: "Ember", black: "Black", light: "Light", liquid: "Liquid",
  paper: "Paper", terminal: "Terminal", dusk: "Dusk", system: "System",
};

// Themes that were removed, and the theme that replaces each one.
const renamed = { t3: "black", graphite: "black", midnight: "dusk" };
export const lightThemes = ["light", "paper"];

// Each theme sets these together, so picking one never keeps the last theme's look.
const themeLook = {
  ember: { glass: 0, density: "normal", radius: "soft", size: "m" },
  black: { glass: 0, density: "compact", radius: "sharp", size: "s" },
  light: { glass: 0, density: "normal", radius: "soft", size: "m" },
  liquid: { glass: 63, density: "normal", radius: "round", size: "m" },
  paper: { glass: 0, density: "normal", radius: "square", size: "m" },
  terminal: { glass: 0, density: "normal", radius: "square", size: "m" },
  dusk: { glass: 0, density: "normal", radius: "round", size: "m" },
  system: { glass: 0, density: "normal", radius: "soft", size: "m" },
};

// Each theme's own fonts: head (titles), body, mono. Same as the to-do list.
const stack = {
  instrument: '"Instrument Serif", Georgia, serif',
  geist: '"Geist Variable", system-ui, sans-serif',
  geistMono: '"Geist Mono Variable", ui-monospace, monospace',
  inter: '"Inter Variable", -apple-system, system-ui, sans-serif',
  jetbrains: '"JetBrains Mono Variable", "Geist Mono Variable", ui-monospace, monospace',
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  systemMono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
};
const themeFonts = {
  ember: [stack.instrument, stack.geist, stack.geistMono],
  black: [stack.inter, stack.inter, stack.geistMono],
  light: [stack.instrument, stack.geist, stack.geistMono],
  liquid: [stack.inter, stack.inter, stack.geistMono],
  paper: ['"Fraunces Variable", Georgia, serif', '"Lora Variable", Georgia, serif', '"Courier Prime", "Courier New", monospace'],
  terminal: [stack.jetbrains, stack.jetbrains, stack.jetbrains],
  dusk: ['"DM Serif Display", Georgia, serif', '"DM Sans Variable", system-ui, sans-serif', '"DM Mono", ui-monospace, monospace'],
};
// A font choice replaces the theme's fonts ("auto" keeps them). Same choices as the to-do list.
export const fonts = {
  auto: { name: "Auto" },
  instrument: { name: "Serif", head: stack.instrument, body: stack.instrument, mono: stack.instrument },
  geist: { name: "Geist", head: stack.geist, body: stack.geist, mono: stack.geistMono },
  mono: { name: "Mono", head: stack.jetbrains, body: stack.jetbrains, mono: stack.jetbrains },
  system: { name: "System", head: stack.system, body: stack.system, mono: stack.systemMono },
};
const oldFonts = { inter: "auto", serif: "instrument" };

// dark and light pairs: [done, doing]. "auto" follows the theme text and accent.
export const statusPresets = {
  auto: { name: "Theme", dark: ["color-mix(in srgb, var(--text) 84%, var(--bg))", "var(--accent)"], light: null },
  mono: { name: "Mono", dark: ["#f2f2f2", "#8c8c92"], light: ["#1f1f1c", "#8a877d"] },
  coral: { name: "Coral and amber", dark: ["#ff8f7a", "#f0b650"], light: ["#b4402c", "#8f5e00"] },
  mint: { name: "Mint and violet", dark: ["#7be0c0", "#a995ff"], light: ["#0f7a58", "#5b43c7"] },
  ivory: { name: "Ivory and ember", dark: ["#efe6d0", "#f08a4b"], light: ["#5c5238", "#b4501a"] },
  sky: { name: "Sky and lime", dark: ["#7cc4ff", "#b6e35a"], light: ["#1768a8", "#4f7a0a"] },
};

// The to-do list's accent and text colour choices.
export const accents = ["#ff6b57", "#f0b35a", "#7ee0a1", "#5eb8ff", "#c59bff", "#ff8fc7"];
export const textColors = ["#ffffff", "#f3ead9", "#ffd9a0", "#bfe3ff", "#b8ffc8", "#111111"];
// Terminal's own option: the phosphor colour.
export const phosphors = { green: ["Green", "#39ff7a"], amber: ["Amber", "#ffc439"], cyan: ["Cyan", "#39e8ff"], white: ["White", "#dcdcdc"] };

export const defaults = {
  theme: "black", glass: 0, status: "auto", doneColor: "#f2f2f2", doingColor: "#8c8c92",
  accent: null, text: null, density: "compact", radius: "sharp", size: "s", font: "auto",
  phosphor: "green", motion: false, transparency: false,
};

export const radii = { square: 0.2, sharp: 0.45, soft: 1, round: 1.5 };
export const sizes = { s: 0.92, m: 1, l: 1.12 };
export const densities = { compact: "9px", normal: "14px", roomy: "20px" };
const oldDensities = { comfortable: "normal" };

const pick = (value, list, fallback) => (Object.hasOwn(list, value) ? value : fallback);
const hex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export function clean(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  const theme = typeof o.theme === "string" ? renamed[o.theme] ?? o.theme : o.theme;
  const size = typeof o.size === "string" ? o.size.toLowerCase() : o.size;
  return {
    theme: pick(theme, themes, defaults.theme),
    glass: Math.min(100, Math.max(0, Math.round(Number(o.glass ?? defaults.glass)) || 0)),
    status: o.status === "custom" ? "custom" : pick(o.status, statusPresets, defaults.status),
    doneColor: hex(o.doneColor) ? o.doneColor : defaults.doneColor,
    doingColor: hex(o.doingColor) ? o.doingColor : defaults.doingColor,
    accent: hex(o.accent) ? o.accent : null,
    text: hex(o.text) ? o.text : null,
    density: pick(oldDensities[o.density] ?? o.density, densities, defaults.density),
    radius: pick(o.radius, radii, defaults.radius),
    size: pick(size, sizes, defaults.size),
    font: pick(oldFonts[o.font] ?? o.font, fonts, defaults.font),
    phosphor: pick(o.phosphor, phosphors, defaults.phosphor),
    motion: o.motion === true,
    transparency: o.transparency === true,
  };
}

const keyFor = (userId) => "planner-appearance" + (userId ? ":" + userId : "");
const oldKeyFor = (userId) => "planner-theme" + (userId ? ":" + userId : "");

export function loadAppearance(userId, fallback) {
  try {
    const stored = localStorage.getItem(keyFor(userId));
    if (stored) return clean(JSON.parse(stored));
  } catch { /* fall through to the old key */ }
  if (fallback) return fallback;
  let old = null;
  try { old = localStorage.getItem(oldKeyFor(userId)); } catch { /* no storage */ }
  const theme = clean({ theme: old }).theme;
  return clean({ ...defaults, ...themeLook[theme], theme });
}

export function saveAppearance(userId, value) {
  try { localStorage.setItem(keyFor(userId), JSON.stringify(value)); } catch { /* storage full */ }
}

// Picking a theme sets its whole look and drops colours picked on the last one; any other change is a single field.
export function change(current, patch) {
  if (patch.theme && patch.theme !== current.theme) {
    return clean({ ...current, ...themeLook[clean({ theme: patch.theme }).theme], ...patch, accent: null, text: null });
  }
  return clean({ ...current, ...patch });
}

export function luminance(color) {
  const n = parseInt(color.slice(1), 16);
  const ch = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(n >> 16) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const resolveTheme = (theme, systemLight) => (theme === "system" ? (systemLight ? "light" : "ember") : theme);

export function statusColors(a, resolvedTheme) {
  if (a.status === "custom") return [a.doneColor, a.doingColor];
  const p = statusPresets[a.status];
  return lightThemes.includes(resolvedTheme) && p.light ? p.light : p.dark;
}

export function applyAppearance(a, system) {
  const root = document.documentElement;
  const theme = resolveTheme(a.theme, system);
  root.dataset.theme = theme;
  root.dataset.density = a.density;
  root.dataset.radius = a.radius;
  root.dataset.font = a.font;
  root.dataset.size = a.size;
  if (theme === "terminal" && a.phosphor !== "green") root.dataset.phosphor = a.phosphor;
  else delete root.dataset.phosphor;
  const reduce = a.transparency || matchMedia("(prefers-reduced-transparency: reduce)").matches;
  const glass = reduce ? 0 : a.glass / 100;
  root.dataset.glass = glass > 0 ? "on" : "off";
  root.dataset.motion = a.motion ? "reduce" : "full";
  const set = (name, value) => (value == null ? root.style.removeProperty(name) : root.style.setProperty(name, value));
  // Glass 100 leaves a tenth of the panel colour; Liquid's default 63 leaves the to-do list's 43%.
  set("--glass-mix", Math.round(100 - glass * 90) + "%");
  set("--glass-blur", "blur(" + Math.round(glass * 20) + "px) saturate(" + (1 + glass * 1.2).toFixed(2) + ")");
  set("--rs", radii[a.radius]);
  set("--fs", sizes[a.size]);
  set("--gap", densities[a.density]);
  const own = themeFonts[theme];
  const f = fonts[a.font];
  set("--font-head", f.head ?? own[0]);
  set("--font-body", f.body ?? own[1]);
  set("--mono", f.mono ?? own[2]);
  root.dataset.head = /serif/i.test(f.head ?? own[0]) && !/sans-serif/.test(f.head ?? own[0]) ? "serif" : "sans";
  // A text colour replaces the theme's text shades with the one colour at different strengths.
  set("--text", a.text);
  set("--muted", a.text && `color-mix(in srgb, ${a.text} 70%, transparent)`);
  set("--faint", a.text && `color-mix(in srgb, ${a.text} 56%, transparent)`);
  set("--line", a.text && `color-mix(in srgb, ${a.text} 12%, transparent)`);
  const [done, doing] = statusColors(a, theme);
  set("--done", done);
  set("--doing", doing);
  set("--accent", a.accent);
  set("--on-accent", a.accent ? (contrast(a.accent, "#ffffff") >= contrast(a.accent, "#111318") ? "#ffffff" : "#111318") : null);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",
    getComputedStyle(root).getPropertyValue("--bg").trim());
}

/** A project's look: its own if set, else last device-only look for it, else yours with its theme. */
export function projectLook(project, base, userId) {
  if (project.appearance) return clean(project.appearance);
  const legacy = loadAppearance((userId || "local") + ":project:" + project.id, null);
  if (legacy) return legacy;
  return project.theme ? change(base, { theme: project.theme }) : base;
}
