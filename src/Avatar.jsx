import React, { useState } from "react";

export function Avatar({ member, size = 24 }) {
  const [failed, setFailed] = useState("");
  const name =
    (typeof member === "string"
      ? member
      : member?.name || member?.email || member?.id
    )?.trim() || "?";
  const image = member?.image;
  return (
    <span
      className="planner-avatar"
      title={name}
      role="img"
      aria-label={name}
      style={{
        display: "inline-grid",
        placeItems: "center",
        flex: "none",
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        backgroundColor: member?.color || "var(--accent)",
        color: "var(--ink, var(--bg))",
        fontSize: size * 0.48,
        lineHeight: 1,
        fontWeight: 650,
        userSelect: "none",
        verticalAlign: "middle",
      }}
    >
      {image && image !== failed ? (
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          width={size}
          height={size}
          draggable={false}
          referrerPolicy="no-referrer"
          style={{ objectFit: "cover" }}
          onError={() => setFailed(image)}
        />
      ) : (
        Array.from(name)[0].toUpperCase()
      )}
    </span>
  );
}

export function Avatars({ members = [], max = 3, size = 22 }) {
  if (!members.length) return null;
  return (
    <span
      className="planner-avatars"
      style={{ display: "inline-flex", alignItems: "center", flex: "none" }}
    >
      {members.slice(0, max).map((member, i) => (
        <span
          key={member.id || member.email || i}
          style={{
            display: "flex",
            marginLeft: i ? -size * 0.2 : 0,
            borderRadius: "50%",
            boxShadow: "0 0 0 2px var(--bg)",
          }}
        >
          <Avatar member={member} size={size} />
        </span>
      ))}
      {members.length > max && (
        <span style={{ marginLeft: 4, fontSize: 11 }}>
          +{members.length - max}
        </span>
      )}
    </span>
  );
}

export default Avatar;
