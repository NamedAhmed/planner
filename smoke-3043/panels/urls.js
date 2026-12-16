export function safeURL(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}
export function repoPath(value) {
  const clean = String(value)
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/i, "");
  return /^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(clean) &&
    ![".", ".."].includes(clean.split("/")[1])
    ? clean
    : "";
}
