"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { entryLabel, hostOf } from "@/lib/entries";
import type { EntryView } from "@/lib/types";

type Props = {
  entries: EntryView[];
  /** Full-page links are `${hrefBase}${id}`. */
  hrefBase: string;
  children: React.ReactNode;
  /** Turn off click-to-open (e.g. while selecting). */
  disabled?: boolean;
  /** Called when the reader nears the end, so a paged grid can load more. */
  onNearEnd?: () => void;
};

/**
 * Opens grid tiles in an overlay instead of navigating. Tiles are found by
 * their `data-entry-id`; ctrl/cmd/shift-clicks and middle clicks still behave
 * like normal links.
 */
export function LightboxScope({ entries, hrefBase, children, disabled, onNearEnd }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const index = openId ? entries.findIndex((e) => e.id === openId) : -1;

  function onClickCapture(e: React.MouseEvent) {
    if (disabled || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const tile = (e.target as HTMLElement).closest<HTMLElement>("a[data-entry-id]");
    if (!tile) return;
    const id = tile.dataset.entryId!;
    if (!entries.some((x) => x.id === id)) return;
    e.preventDefault();
    e.stopPropagation();
    setOpenId(id);
  }

  return (
    <div onClickCapture={onClickCapture}>
      {children}
      {index >= 0 && (
        <Lightbox
          entries={entries}
          index={index}
          hrefBase={hrefBase}
          onIndex={(i) => {
            setOpenId(entries[i].id);
            if (i >= entries.length - 3) onNearEnd?.();
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function Lightbox({
  entries,
  index,
  hrefBase,
  onIndex,
  onClose,
}: {
  entries: EntryView[];
  index: number;
  hrefBase: string;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const entry = entries[index];
  const hasPrev = index > 0;
  const hasNext = index < entries.length - 1;
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<number | null>(null);

  const router = useRouter();
  // Owner views (vault links) can jump straight to editing with E.
  const editable = hrefBase.startsWith("/vault/");
  const prev = useCallback(() => hasPrev && onIndex(index - 1), [hasPrev, index, onIndex]);
  const next = useCallback(() => hasNext && onIndex(index + 1), [hasNext, index, onIndex]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
      else if ((e.key === "e" || e.key === "E") && editable && !e.metaKey && !e.ctrlKey) router.push(`${hrefBase}${entry.id}?edit=1`);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, prev, next, editable, hrefBase, entry.id, router]);

  // Freeze the page behind, and put focus inside for keyboard and screen readers.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = before;
      opener?.focus?.();
    };
  }, []);

  // Warm the neighbours so arrowing through feels instant.
  useEffect(() => {
    for (const n of [entries[index - 1], entries[index + 1]]) {
      const src = n?.displayUrl ?? n?.thumbUrl;
      if (src) new Image().src = src;
    }
  }, [entries, index]);

  const meta = [
    entry.made_on && new Date(entry.made_on + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
    entry.medium,
  ].filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={entryLabel(entry)}
      className="fixed inset-0 z-50 flex flex-col bg-paper/97 backdrop-blur-sm"
      onPointerDown={(e) => (swipe.current = e.clientX)}
      onPointerUp={(e) => {
        if (swipe.current === null) return;
        const dx = e.clientX - swipe.current;
        swipe.current = null;
        if (e.pointerType !== "mouse" && Math.abs(dx) > 60) (dx > 0 ? prev : next)();
      }}
    >
      <div className="flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <p className="eyebrow">
          Bay {String(index + 1).padStart(2, "0")} / {entries.length}
        </p>
        <div className="flex items-center gap-5 text-sm">
          <Link href={`${hrefBase}${entry.id}`} className="link-quiet">
            Open page ↗
          </Link>
          <button ref={closeRef} type="button" onClick={onClose} className="link-quiet text-xl leading-none" aria-label="Close (Esc)">
            ×
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-5 md:px-20" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <Media entry={entry} />
        {hasPrev && (
          <button type="button" onClick={prev} aria-label="Previous (←)" className="absolute top-1/2 left-2 hidden -translate-y-1/2 p-3 text-2xl text-muted hover:text-ink md:block">
            ←
          </button>
        )}
        {hasNext && (
          <button type="button" onClick={next} aria-label="Next (→)" className="absolute top-1/2 right-2 hidden -translate-y-1/2 p-3 text-2xl text-muted hover:text-ink md:block">
            →
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-5 py-4 md:px-8">
        <div className="min-w-0">
          <p className="truncate font-display text-2xl">{entryLabel(entry)}</p>
          {meta.length > 0 && <p className="text-sm text-muted">{meta.join(" · ")}</p>}
        </div>
        {entry.tags.length > 0 && <p className="eyebrow">{entry.tags.map((t) => `#${t}`).join("  ")}</p>}
      </div>
    </div>
  );
}

function Media({ entry }: { entry: EntryView }) {
  const src = entry.displayUrl ?? entry.thumbUrl;
  if ((entry.kind === "image" || entry.kind === "sketch") && src) {
    return (
      // key: show the new picture immediately instead of morphing the old one.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={entry.id}
        src={src}
        alt={entry.title ?? ""}
        className="max-h-full max-w-full object-contain"
        // Reserve the picture's space from the start (an image still loading would otherwise collapse to nothing),
        // and paint the already-cached grid thumbnail in it until the large copy lands.
        style={{
          height: "100%",
          width: "auto",
          aspectRatio: entry.width && entry.height ? `${entry.width} / ${entry.height}` : undefined,
          backgroundImage: entry.thumbUrl ? `url("${entry.thumbUrl}")` : undefined,
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center",
        }}
      />
    );
  }
  if (entry.kind === "link") {
    return (
      <a href={entry.url!} target="_blank" rel="noreferrer nofollow" className="group block max-h-full w-full max-w-2xl overflow-auto border border-line bg-surface">
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="block max-h-[45vh] w-full border-b border-line object-cover" />
        )}
        <div className="p-6">
          <p className="eyebrow">↗ {hostOf(entry.url)}</p>
          <p className="mt-3 font-display text-3xl group-hover:underline">{entry.title ?? entry.url}</p>
          {entry.body && <p className="mt-3 text-muted">{entry.body}</p>}
        </div>
      </a>
    );
  }
  if (entry.kind === "text") {
    return (
      <div className="max-h-full w-full max-w-2xl overflow-auto border border-line bg-surface p-8 md:p-12">
        <p className="prose-note">{entry.body}</p>
      </div>
    );
  }
  return <p className="eyebrow">{entry.image_status === "failed" ? "This image could not be processed" : "Processing…"}</p>;
}
