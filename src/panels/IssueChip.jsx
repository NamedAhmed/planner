import React from "react";
import { CircleDot, CircleCheck } from "lucide-react";
import { safeURL } from "./urls.js";

/** Small "#123" chip on a task row that opens the GitHub issue. */
export default function IssueChip({ issue }) {
  const url = issue && safeURL(issue.url);
  if (!url) return null;
  const closed = issue.state === "closed";
  return (
    <a className="issuechip chiplet" data-state={closed ? "closed" : "open"} href={url} target="_blank"
      rel="noreferrer" title={issue.repo + " #" + issue.number + (closed ? " (closed)" : "")}
      onPointerDown={(e) => e.stopPropagation()}>
      {closed ? <CircleCheck /> : <CircleDot />}#{issue.number}
    </a>
  );
}
