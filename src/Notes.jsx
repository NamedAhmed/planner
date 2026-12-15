import React from "react";
import { ArrowRight, Check } from "lucide-react";
import { ideaLine, doneLine } from "./model";

/**
 * One plain note per project. The textarea's own text is transparent; a mirror
 * underneath paints it, so ideas ("- …") can carry a "→ task" button and
 * converted lines ("✓ …") can be struck through, exactly where they wrap.
 */
export default function Notes({ p, patchNote, toTask, findTask }) {
  const text = p.note || "";
  const lines = text.split("\n");
  return (
    <div className="notes">
      <div className="notebody">
        <div className="notemirror" aria-hidden="true">
          {lines.map((line, i) => {
            const idea = ideaLine.exec(line);
            const done = !idea && doneLine.exec(line);
            const task = done && findTask(done[1]);
            return (
              <div
                key={i}
                className={idea ? "idea" : done ? "converted" : undefined}
              >
                {line || "​"}
                {idea && (
                  <button
                    tabIndex={-1}
                    className="totask"
                    title={"Make task: " + idea[1]}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toTask(i)}
                  >
                    <ArrowRight />
                    task
                  </button>
                )}
                {task && (
                  <button
                    tabIndex={-1}
                    className="totask linked"
                    title={"Show task in " + (task.tag || "General")}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => findTask(done[1], true)}
                  >
                    <Check />
                    {task.tag || "General"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <textarea
          aria-label="Project notes"
          spellCheck
          placeholder={"Jot ideas here.\n- Lines starting with a dash can become tasks"}
          value={text}
          onChange={(e) => patchNote(e.target.value)}
        />
      </div>
    </div>
  );
}
