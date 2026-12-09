"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setCollectionOrder } from "@/app/actions/collections";
import { entryLabel } from "@/lib/entries";
import type { EntryView } from "@/lib/types";

/** Reorder a collection by dragging rows, or with the arrow buttons (keyboard and touch friendly). */
export function ArrangeList({ collectionId, entries }: { collectionId: string; entries: EntryView[] }) {
  const router = useRouter();
  const [items, setItems] = useState(entries);
  const [dragging, setDragging] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = items.some((e, i) => e.id !== entries[i]?.id);

  function move(from: number, to: number) {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((prev) => {
      const next = [...prev];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    const res = await setCollectionOrder(
      collectionId,
      items.map((e) => e.id),
    );
    setSaving(false);
    if (res.error) return setError(res.error);
    router.push(`/vault/collections/${collectionId}`);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button type="button" className="btn shrink-0 whitespace-nowrap" disabled={!dirty || saving} onClick={save}>
          {saving ? "Saving…" : "Save order"}
        </button>
        <button type="button" className="btn btn-ghost shrink-0" onClick={() => router.push(`/vault/collections/${collectionId}`)}>
          Done
        </button>
        <p className="text-sm text-muted">Drag rows, or use the arrows. Visitors see public entries in this order.</p>
      </div>
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      <ol className="divide-y divide-line border-y border-line">
        {items.map((e, i) => (
          <li
            key={e.id}
            draggable
            onDragStart={() => setDragging(i)}
            onDragEnd={() => setDragging(null)}
            onDragOver={(ev) => {
              ev.preventDefault();
              if (dragging !== null && dragging !== i) {
                move(dragging, i);
                setDragging(i);
              }
            }}
            className={`flex cursor-grab items-center gap-4 bg-surface px-3 py-2 active:cursor-grabbing ${dragging === i ? "opacity-40" : ""}`}
          >
            <span className="eyebrow w-6 text-right">{i + 1}</span>
            <span aria-hidden className="text-faint">⋮⋮</span>
            <div className="h-12 w-12 shrink-0 overflow-hidden border border-line bg-paper">
              {e.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.thumbUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="eyebrow flex h-full items-center justify-center text-[9px]">{e.kind}</span>
              )}
            </div>
            <span className="min-w-0 flex-1 truncate text-sm">{entryLabel(e)}</span>
            {!e.is_public && <span className="eyebrow text-[10px]">Private</span>}
            <span className="flex gap-1">
              <button type="button" aria-label="Move up" className="btn btn-ghost px-2 py-1" disabled={i === 0} onClick={() => move(i, i - 1)}>
                ↑
              </button>
              <button
                type="button"
                aria-label="Move down"
                className="btn btn-ghost px-2 py-1"
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
