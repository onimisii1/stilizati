"use client";

import { useEffect, useId, useRef, useState } from "react";

export type DropdownOption = { value: string; label: string };

/**
 * Themed replacement for <select>: native option lists are drawn by the
 * operating system and ignore the site's palette and type. Keyboard: Enter,
 * Space or ↓ opens; ↑ ↓ move; Enter picks; Esc closes; typing jumps to a match.
 */
export function Dropdown({
  label,
  value,
  options,
  onChange,
  placeholder,
  tone = "light",
  align = "left",
  dropUp,
}: {
  /** Accessible name; also shown as "Label: all" when nothing is picked. */
  label: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  /** Text when no value is chosen (default "Label: all"). */
  placeholder?: string;
  tone?: "light" | "dark";
  align?: "left" | "right";
  dropUp?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();
  const all: DropdownOption[] = placeholder === undefined ? [{ value: "", label: `${label}: all` }, ...options] : [...options];
  const current = all.find((o) => o.value === value);
  const shown = current?.label ?? placeholder ?? `${label}: all`;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function openAt() {
    setActive(Math.max(0, all.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function pick(i: number) {
    const o = all[i];
    setOpen(false);
    if (o && o.value !== value) onChange(o.value);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        openAt();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(all.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : all.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // don't also clear a selection or close a lightbox
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = all.findIndex((o) => o.label.toLowerCase().replace(/^#/, "").startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    }
  }

  const dark = tone === "dark";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openAt())}
        onKeyDown={onKeyDown}
        className={`flex items-center gap-2 border px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors ${
          dark
            ? "border-paper/40 bg-accent text-paper hover:border-paper"
            : `bg-surface text-ink hover:border-line-strong ${value ? "border-ink" : "border-line"}`
        }`}
      >
        <span className="max-w-48 truncate">{shown}</span>
        <svg aria-hidden width="9" height="6" viewBox="0 0 9 6" className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M.5.5 4.5 4.5 8.5.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          className={`absolute z-40 max-h-72 min-w-full overflow-auto border py-1 text-sm shadow-lg ${
            dropUp ? "bottom-full mb-1" : "top-full mt-1"
          } ${align === "right" ? "right-0" : "left-0"} ${dark ? "border-paper bg-accent text-paper" : "border-line-strong bg-surface text-ink"}`}
        >
          {all.map((o, i) => {
            const selected = o.value === value;
            return (
              <li
                key={o.value || "__all"}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={selected}
                onPointerEnter={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
                className={`flex cursor-pointer items-center justify-between gap-6 px-3 py-1.5 whitespace-nowrap ${
                  i === active ? (dark ? "bg-paper/15" : "bg-accent text-on-accent") : ""
                } ${!o.value && placeholder === undefined ? (dark ? "text-paper/60" : "text-muted") : ""}`}
              >
                <span>{o.label}</span>
                <span aria-hidden className={`text-xs ${selected ? "opacity-100" : "opacity-0"}`}>
                  ✓
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
