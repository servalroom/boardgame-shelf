import { useState } from "react";
import type { User } from "../../shared/types";

export function Avatar({
  person,
  size = "normal",
}: {
  size?: "small" | "compact" | "normal";
  person: Pick<User, "displayName" | "avatarUrl">;
}) {
  const [failed, setFailed] = useState(false);
  const style = `inline-flex ${size === "small" ? "size-5 text-xs" : size === "compact" ? "size-8" : "size-10"} shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-800`;
  return person.avatarUrl && !failed ? (
    <img className={style} src={person.avatarUrl} alt="" onError={() => setFailed(true)} />
  ) : (
    <span aria-hidden="true" className={style}>
      {Array.from(person.displayName)[0]}
    </span>
  );
}
