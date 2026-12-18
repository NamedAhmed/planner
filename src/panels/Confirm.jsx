import React, { useRef } from "react";
import { useDismiss } from "./useDismiss.js";

/** Inline "Delete this?" prompt. Cancel, Escape or a press anywhere else dismisses it. */
export function Confirm({ label, cancel, confirm }) {
  const ref = useRef();
  useDismiss(ref, cancel);
  return (
    <span ref={ref} className="confirm">
      <small>{label}</small>
      <button onClick={cancel}>Cancel</button>
      <button onClick={confirm}>Delete</button>
    </span>
  );
}
