"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { loadEntriesPage, type GridScope } from "@/app/actions/browse";
import { bulkEntries, restoreEntries, type BulkOp } from "@/app/actions/bulk";
import type { EntryFilters } from "@/lib/entries";
import { listen, type PendingEntry } from "@/lib/pendingEntries";
import type { EntryView } from "@/lib/types";
import { Dropdown } from "./Dropdown";
import { EntryCard } from "./EntryCard";
import { LightboxScope } from "./Lightbox";
import { TagInput } from "./TagInput";
import { toast } from "./Toaster";

type Props = {
  initial: EntryView[];
  initialHasMore: boolean;
  scope: GridScope;
  filters: EntryFilters;
  /** Entry links are `${hrefBase}${id}`. */
  hrefBase: string;
  showVisibility?: boolean;
  empty?: React.ReactNode;
  /**
   * Owner's vault: tiles can be selected for bulk actions, and entries added
   * elsewhere on the page (paste) appear here straight away.
   */
  owner?: { collections: { id: string; title: string }[]; tags: string[] };
};

/**
 * Masonry grid: first page rendered by the server, the rest fetched as the
 * reader nears the bottom. Tiles open in a lightbox. Give it a `key` that
 * changes with the filters so a new search starts from the top.
 */
export function InfiniteGrid({ initial, initialHasMore, scope, filters, hrefBase, showVisibility, empty, owner }: Props) {
  const router = useRouter();
  const [entries, setEntries] = useState(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<PendingEntry[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastPicked = useRef<number | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const selecting = selected.size > 0;
  // Forget the range anchor whenever the selection empties.
  useEffect(() => {
    if (!selecting) lastPicked.current = null;
  }, [selecting]);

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

  // Entries being added elsewhere (paste): placeholder first, real tile when done.
  useEffect(() => {
    if (!owner) return;
    const offs = [
      listen("stilizati:pending", (p) => setPending((prev) => [p, ...prev])),
      listen("stilizati:added", ({ tempId, view }) => {
        setPending((prev) => prev.filter((p) => p.tempId !== tempId));
        if (view) setEntries((prev) => [view, ...prev.filter((e) => e.id !== view.id)]);
      }),
      listen("stilizati:failed", ({ tempId }) => setPending((prev) => prev.filter((p) => p.tempId !== tempId))),
    ];
    return () => offs.forEach((off) => off());
  }, [owner]);

  // Esc clears a selection (unless the lightbox is what's open).
  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog]") && setSelected(new Set());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting]);

  function pick(index: number, range: boolean) {
    const id = entries[index].id;
    setSelected((prev) => {
      const next = new Set(prev);
      // A range only makes sense from a tile picked in this same selection.
      if (range && prev.size > 0 && lastPicked.current !== null && lastPicked.current < entries.length) {
        const [a, b] = [lastPicked.current, index].sort((x, y) => x - y);
        for (let i = a; i <= b; i++) next.add(entries[i].id);
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastPicked.current = index;
  }

  /** While selecting, a click (or any shift-click) on a tile selects instead of opening. */
  function onTileClickCapture(e: React.MouseEvent, index: number) {
    if (!owner || !(selecting || e.shiftKey)) return;
    e.preventDefault();
    e.stopPropagation();
    pick(index, e.shiftKey);
  }

  /** Flip one tile's visibility: instantly on screen, rolled back if the save fails. */
  async function toggleVisibility(entry: EntryView) {
    const next = !entry.is_public;
    setEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, is_public: next } : x)));
    const res = await bulkEntries([entry.id], { type: "visibility", isPublic: next }).catch(() => ({ ok: false, error: "Couldn't reach the server." }));
    if (!res.ok) {
      setEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, is_public: !next } : x)));
      toast(res.error ?? "Couldn't change visibility.", { tone: "error" });
      return;
    }
    toast(next ? "Now public" : "Now private");
    router.refresh();
  }

  /** Apply a bulk action, updating the grid first and rolling back if the server says no. */
  async function run(op: BulkOp, label: string) {
    const ids = [...selected];
    const before = entries;
    if (op.type === "visibility") setEntries((prev) => prev.map((e) => (selected.has(e.id) ? { ...e, is_public: op.isPublic } : e)));
    if (op.type === "delete") setEntries((prev) => prev.filter((e) => !selected.has(e.id)));
    if (op.type === "addTags") {
      const add = op.tags.split(/[,#\n]/).map((t) => t.trim().toLowerCase()).filter(Boolean);
      setEntries((prev) => prev.map((e) => (selected.has(e.id) ? { ...e, tags: [...new Set([...e.tags, ...add])].sort() } : e)));
    }
    setSelected(new Set());

    const res = await bulkEntries(ids, op).catch(() => ({ ok: false, error: "Couldn't reach the server.", count: 0 }));
    if (!res.ok) {
      setEntries(before);
      setSelected(new Set(ids));
      toast(res.error ?? "That didn't work.", { tone: "error" });
      return;
    }
    const message = label.replace("{n}", String(res.count ?? ids.length));
    if (op.type === "delete") {
      // No "are you sure?": deleting is undoable instead.
      toast(message, {
        action: {
          label: "Undo",
          onClick: async () => {
            const removed = before.filter((e) => ids.includes(e.id));
            setEntries((prev) => {
              const present = new Set(prev.map((e) => e.id));
              const added = prev.filter((e) => !before.some((b) => b.id === e.id)); // e.g. pasted since
              // Put them back where they were among what's still loaded.
              return [...added, ...before.filter((e) => present.has(e.id) || removed.includes(e))];
            });
            const undo = await restoreEntries(ids);
            if (!undo.ok) toast(undo.error ?? "Couldn't restore.", { tone: "error" });
            router.refresh();
          },
        },
      });
    } else {
      toast(message);
    }
    router.refresh();
  }

  if (!entries.length && !pending.length) return <div className="py-24 text-center text-muted">{empty ?? "Nothing here yet."}</div>;

  return (
    <>
      <LightboxScope entries={entries} hrefBase={hrefBase} disabled={selecting} onNearEnd={loadMore}>
        <div className="masonry">
          {pending.map((p) => (
            <PendingTile key={p.tempId} p={p} />
          ))}
          {entries.map((e, i) => {
            const isSel = selected.has(e.id);
            return (
              <div key={e.id} className="group/tile relative" onClickCapture={(ev) => onTileClickCapture(ev, i)}>
                <div className={isSel ? "outline-2 outline-offset-2 outline-accent" : ""}>
                  <EntryCard entry={e} href={`${hrefBase}${e.id}`} showVisibility={showVisibility} />
                </div>
                {owner && (
                  <button
                    type="button"
                    aria-label={isSel ? "Deselect" : "Select"}
                    aria-pressed={isSel}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      pick(i, ev.shiftKey);
                    }}
                    className={`absolute top-2 left-5 z-10 flex h-6 w-6 items-center justify-center border text-xs transition-opacity ${
                      isSel ? "border-accent bg-accent text-on-accent opacity-100" : "border-line-strong bg-paper/90 text-transparent"
                    } ${selecting ? "opacity-100" : "opacity-0 group-hover/tile:opacity-100 focus:opacity-100"}`}
                  >
                    ✓
                  </button>
                )}
                {owner && !selecting && (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      toggleVisibility(e);
                    }}
                    title={e.is_public ? "Public: click to make private" : "Private: click to make public"}
                    aria-label={e.is_public ? `Make “${e.title ?? "entry"}” private` : `Make “${e.title ?? "entry"}” public`}
                    className="eyebrow absolute top-2 right-5 z-10 border border-line-strong bg-paper/90 px-1.5 py-0.5 text-[10px] opacity-0 transition-opacity group-hover/tile:opacity-100 hover:border-ink hover:text-ink focus:opacity-100"
                  >
                    {e.is_public ? "Public" : "Private"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </LightboxScope>

      <div ref={sentinel} className="eyebrow flex h-16 items-center justify-center">
        {failed ? (
          <button type="button" onClick={loadMore} className="link-quiet">
            Couldn&apos;t load more. Retry
          </button>
        ) : loading ? (
          "Loading more bays…"
        ) : hasMore ? (
          <button type="button" onClick={loadMore} className="link-quiet">
            Load more
          </button>
        ) : entries.length > 24 ? (
          "End of level"
        ) : null}
      </div>

      {owner && selecting && (
        <SelectionBar
          count={selected.size}
          allLoaded={selected.size === entries.length}
          collections={owner.collections}
          allTags={owner.tags}
          onAll={() => setSelected(new Set(entries.map((e) => e.id)))}
          onClear={() => setSelected(new Set())}
          run={run}
        />
      )}
    </>
  );
}

function PendingTile({ p }: { p: PendingEntry }) {
  return (
    <div className="bay">
      <div className="relative overflow-hidden border border-line bg-surface">
        {p.previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.previewUrl} alt="" className="block h-auto w-full opacity-50" />
        ) : (
          <p className="line-clamp-6 p-4 text-sm text-muted">{p.label}</p>
        )}
        <span className="eyebrow absolute inset-x-0 bottom-0 bg-paper/90 px-2 py-1 text-[10px]">Adding…</span>
      </div>
      <p className="mt-2.5 truncate text-xs text-muted uppercase">{p.label}</p>
      <div aria-hidden className="wheel-stop" />
    </div>
  );
}

function SelectionBar({
  count,
  allLoaded,
  collections,
  allTags,
  onAll,
  onClear,
  run,
}: {
  count: number;
  allLoaded: boolean;
  collections: { id: string; title: string }[];
  allTags: string[];
  onAll: () => void;
  onClear: () => void;
  run: (op: BulkOp, label: string) => void;
}) {
  const [tagging, setTagging] = useState(false);
  const [tags, setTags] = useState("");
  const plural = (n: string) => `{n} ${n}`;

  return (
    <div className="fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
      <div role="toolbar" aria-label="Selected entries" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-2 border-paper bg-accent px-4 py-2.5 text-sm font-bold text-paper shadow-lg">
        <span className="eyebrow text-paper/70">{count} selected</span>
        {!allLoaded && (
          <button type="button" onClick={onAll} className="opacity-80 hover:opacity-100">
            Select all
          </button>
        )}
        <span className="h-4 w-px bg-paper/25" />
        <button type="button" onClick={() => run({ type: "visibility", isPublic: true }, `Made ${plural("public")}`)} className="hover:underline">
          Make public
        </button>
        <button type="button" onClick={() => run({ type: "visibility", isPublic: false }, `Made ${plural("private")}`)} className="hover:underline">
          Make private
        </button>
        {collections.length > 0 && (
          <Dropdown
            label="Add to collection"
            placeholder="Add to collection…"
            value=""
            tone="dark"
            dropUp
            options={collections.map((c) => ({ value: c.id, label: c.title }))}
            onChange={(id) => {
              const c = collections.find((x) => x.id === id);
              if (c) run({ type: "addToCollection", collectionId: c.id }, `Added {n} to “${c.title}”`);
            }}
          />
        )}
        {tagging ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tags.trim()) return;
              run({ type: "addTags", tags }, "Tagged {n}");
              setTags("");
              setTagging(false);
            }}
            className="flex items-center gap-1"
          >
            <div className="w-40 text-ink">
              <TagInput
                autoFocus
                dropUp
                value={tags}
                onChange={setTags}
                suggestions={allTags}
                placeholder="tag, another"
                className="w-full border border-paper/30 bg-transparent px-1.5 py-0.5 text-paper placeholder:text-paper/40"
              />
            </div>
            <button className="hover:underline">Add</button>
          </form>
        ) : (
          <button type="button" onClick={() => setTagging(true)} className="hover:underline">
            Add tags
          </button>
        )}
        <button
          type="button"
          onClick={() => run({ type: "delete" }, "Deleted {n}")}
          className="bg-paper px-2 py-0.5 text-danger hover:underline"
        >
          Delete
        </button>
        <span className="h-4 w-px bg-paper/25" />
        <button type="button" onClick={onClear} className="opacity-80 hover:opacity-100" aria-label="Clear selection (Esc)">
          ✕
        </button>
      </div>
    </div>
  );
}
