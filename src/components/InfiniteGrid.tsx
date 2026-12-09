"use client";

import { useEffect, useRef, useState } from "react";
import { loadEntriesPage, type GridScope } from "@/app/actions/browse";
import type { EntryFilters } from "@/lib/entries";
import type { EntryView } from "@/lib/types";
import { EntryCard } from "./EntryCard";

/**
 * Masonry grid that renders the first page from the server and fetches the
 * rest as the reader nears the bottom. Give it a `key` that changes with the
 * filters so a new search starts from the top.
 */
export function InfiniteGrid({
  initial,
  initialHasMore,
  scope,
  filters,
  hrefBase,
  showVisibility,
  empty,
}: {
  initial: EntryView[];
  initialHasMore: boolean;
  scope: GridScope;
  filters: EntryFilters;
  /** Entry links are `${hrefBase}${id}`. */
  hrefBase: string;
  showVisibility?: boolean;
  empty?: React.ReactNode;
}) {
  const [entries, setEntries] = useState(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  async function loadMore() {
    if (busy.current || !hasMore) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const next = await loadEntriesPage(scope, filters, entries.length);
      setEntries((prev) => {
        const seen = new Set(prev.map((e) => e.id));
        return [...prev, ...next.entries.filter((e) => !seen.has(e.id))];
      });
      setHasMore(next.hasMore);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || failed) return;
    const io = new IntersectionObserver((items) => items.some((i) => i.isIntersecting) && loadMore(), { rootMargin: "1200px" });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, failed, entries.length]);

  if (!entries.length) return <div className="py-24 text-center text-muted">{empty ?? "Nothing here yet."}</div>;

  return (
    <>
      <div className="masonry">
        {entries.map((e) => (
          <EntryCard key={e.id} entry={e} href={`${hrefBase}${e.id}`} showVisibility={showVisibility} />
        ))}
      </div>
      <div ref={sentinel} className="eyebrow flex h-16 items-center justify-center">
        {failed ? (
          <button type="button" onClick={loadMore} className="link-quiet">
            Couldn&apos;t load more. Retry
          </button>
        ) : loading ? (
          "Loading…"
        ) : hasMore ? (
          <button type="button" onClick={loadMore} className="link-quiet">
            Load more
          </button>
        ) : entries.length > 24 ? (
          "End"
        ) : null}
      </div>
    </>
  );
}
