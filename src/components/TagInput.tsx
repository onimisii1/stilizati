"use client";

import { useId, useMemo, useState } from "react";

/**
 * Comma-separated tag field that suggests the user's existing tags for the
 * word being typed (Tab, Enter or a click to accept; ↑ ↓ to choose), so
 * "typography" doesn't quietly become "typograpy".
 */
export function TagInput({
  name,
  defaultValue = "",
  suggestions,
  placeholder,
  className = "field",
  value: controlled,
  onChange,
  autoFocus,
  dropUp,
}: {
  name?: string;
  defaultValue?: string;
  suggestions: string[];
  placeholder?: string;
  className?: string;
  value?: string;
  onChange?: (v: string) => void;
  autoFocus?: boolean;
  /** Open suggestions above the field (for bars pinned to the bottom of the screen). */
  dropUp?: boolean;
}) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const setValue = (v: string) => (onChange ? onChange(v) : setOwn(v));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const parts = value.split(",");
  const current = parts[parts.length - 1].trim().replace(/^#/, "").toLowerCase();
  const used = new Set(parts.slice(0, -1).map((p) => p.trim().replace(/^#/, "").toLowerCase()));
  const matches = useMemo(
    () =>
      current
        ? suggestions
            .filter((t) => t !== current && !used.has(t) && t.includes(current))
            .sort((a, b) => Number(b.startsWith(current)) - Number(a.startsWith(current)))
            .slice(0, 6)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, suggestions, value],
  );
  const showing = open && matches.length > 0;

  function accept(tag: string) {
    const head = parts.slice(0, -1).map((p) => p.trim()).filter(Boolean);
    setValue([...head, tag].join(", ") + ", ");
    setActive(0);
  }

  return (
    <div className="relative">
      <input
        name={name}
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder={placeholder}
        className={className}
        role="combobox"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!showing) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % matches.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a - 1 + matches.length) % matches.length);
          } else if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            accept(matches[active]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {showing && (
        <ul id={listId} role="listbox" className={`absolute right-0 left-0 z-30 ${dropUp ? "bottom-full mb-1" : "top-full mt-1"} border border-line-strong bg-surface py-1 text-sm text-ink shadow-sm`}>
          {matches.map((t, i) => (
            <li
              key={t}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                accept(t);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-1.5 ${i === active ? "bg-paper" : ""}`}
            >
              #{t}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
