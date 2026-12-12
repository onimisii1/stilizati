"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const ENTRY_PAGE = /^\/vault\/entries\/[0-9a-f-]{36}$/i;

export const SHORTCUTS: [string, string][] = [
  ["N", "New entry"],
  ["/", "Search"],
  ["E", "Edit the entry you're looking at"],
  ["← →", "Previous / next in the lightbox"],
  ["Esc", "Close the lightbox, clear a selection"],
  ["Shift-click", "Select entries (then click more, or shift-click a range)"],
  ["Ctrl/⌘ V", "Paste an image, link or text to add it"],
  ["?", "Show this list"],
];

function typingInField(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true']");
}

/** Vault-wide keyboard shortcuts. The lightbox handles its own keys (arrows, E, Esc). */
export function Shortcuts() {
  const router = useRouter();
  const pathname = usePathname();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || typingInField(e.target)) return;
      if (help) {
        if (e.key === "Escape" || e.key === "?") setHelp(false);
        return;
      }
      if (document.querySelector("[role=dialog]")) return;

      if (e.key === "?") {
        e.preventDefault();
        setHelp(true);
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        router.push("/vault/new");
      } else if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>("input[type=search]");
        if (search) {
          e.preventDefault();
          search.focus();
          search.select();
        }
      } else if ((e.key === "e" || e.key === "E") && ENTRY_PAGE.test(pathname)) {
        e.preventDefault();
        router.push(`${pathname}?edit=1`);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help, pathname, router]);

  if (!help) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="fixed inset-0 z-50 flex items-center justify-center bg-paper/80 p-6" onClick={() => setHelp(false)}>
      <div className="w-full max-w-md border border-ink bg-surface p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-display text-3xl">Shortcuts</h2>
          <button type="button" onClick={() => setHelp(false)} className="link-quiet text-xl leading-none" aria-label="Close">
            ×
          </button>
        </div>
        <dl className="divide-y divide-line text-sm">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-6 py-2">
              <dt>
                <kbd className="border border-line-strong bg-paper px-1.5 py-0.5 font-mono text-xs whitespace-nowrap">{k}</kbd>
              </dt>
              <dd className="text-right text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
