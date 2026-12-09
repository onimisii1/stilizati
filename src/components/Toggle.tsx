"use client";

import { useState } from "react";

/** A labelled public/private switch backed by a real checkbox, so it works in plain form posts. */
export function VisibilityToggle({
  name = "is_public",
  defaultChecked = false,
  label = "Public",
  hint,
}: {
  name?: string;
  defaultChecked?: boolean;
  label?: string;
  hint?: string;
}) {
  const [on, setOn] = useState(defaultChecked);
  return (
    <label className="flex cursor-pointer items-start gap-3 select-none">
      <input
        type="checkbox"
        name={name}
        checked={on}
        onChange={(e) => setOn(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={`relative mt-0.5 inline-block h-5 w-9 shrink-0 rounded-full border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 ${
          on ? "border-accent bg-accent" : "border-line-strong bg-surface"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all ${on ? "left-[18px] bg-ink" : "left-0.5 bg-line-strong"}`}
        />
      </span>
      <span>
        <span className="block text-sm">{on ? label : "Private"}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}
