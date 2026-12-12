"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Toast = {
  id: number;
  text: string;
  tone?: "error";
  href?: string;
  linkText?: string;
  /** A button in the toast, e.g. Undo. The toast stays up longer when it has one. */
  action?: { label: string; onClick: () => void };
};
const EVENT = "stilizati:toast";

/** Show a short message at the bottom of the screen (from any client code). */
export function toast(text: string, opts: Omit<Toast, "id" | "text"> = {}) {
  window.dispatchEvent(new CustomEvent<Omit<Toast, "id">>(EVENT, { detail: { text, ...opts } }));
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    let n = 0;
    function onToast(e: Event) {
      const t = { ...(e as CustomEvent<Omit<Toast, "id">>).detail, id: ++n };
      setToasts((prev) => [...prev.slice(-2), t]);
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), t.tone === "error" || t.action ? 8000 : 4000);
    }
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-5 z-[60] flex max-w-sm flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto border px-4 py-2.5 text-sm shadow-sm ${t.tone === "error" ? "border-danger/40 bg-surface text-danger" : "border-2 border-paper bg-accent font-bold text-paper"}`}
        >
          {t.text}
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.onClick();
                setToasts((prev) => prev.filter((x) => x.id !== t.id));
              }}
              className="ml-3 font-medium underline underline-offset-4"
            >
              {t.action.label}
            </button>
          )}
          {t.href && (
            <Link href={t.href} className="ml-3 underline underline-offset-4">
              {t.linkText ?? "View"}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
