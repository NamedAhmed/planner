import React from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { safeURL } from "./transfer";
export default function NotePreview({ text, follow }) {
  const formatted = text.replace(
    /\[\[([^\]\n]+)\]\]/g,
    (_, name) =>
      "[" +
      name +
      "](#note-" +
      encodeURIComponent(name.trim())
        .replaceAll(")", "%29")
        .replaceAll("(", "%28") +
      ")",
  );
  return (
    <Markdown
      remarkPlugins={[gfm]}
      components={{
        img: ({ alt }) => <span>{alt || "Image"}</span>,
        a: ({ href, children }) => {
          if (href?.startsWith("#note-"))
            return (
              <button
                onClick={() => {
                  try {
                    follow(decodeURIComponent(href.slice(6)));
                  } catch {
                    follow(href.slice(6));
                  }
                }}
              >
                {children}
              </button>
            );
          return safeURL(href) ? (
            <a href={safeURL(href)} target="_blank" rel="noreferrer">
              {children}
            </a>
          ) : (
            <span>{children}</span>
          );
        },
      }}
    >
      {formatted || "Nothing written yet."}
    </Markdown>
  );
}
