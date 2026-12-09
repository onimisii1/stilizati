"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { updateEntryField } from "@/app/actions/entries";
import { TagInput } from "./TagInput";
import { toast } from "./Toaster";

/** Click the title to rename the entry; Enter saves, Esc cancels. */
export function InlineTitle({ entryId, title, fallback }: { entryId: string; title: string | null; fallback: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [shown, setShown] = useState(title);

  const finished = useRef(false);

  async function save(next: string) {
    // Enter saves, then the input's blur fires too; only act once.
    if (finished.current) return;
    finished.current = true;
    setEditing(false);
    const clean = next.trim() || null;
    if (clean === shown) return;
    const before = shown;
    setShown(clean); // show it now; undo if the server says no
    const res = await updateEntryField(entryId, { title: next }).catch(() => ({ ok: false as const, error: "Couldn't reach the server." }));
    if (!res.ok) {
      setShown(before);
      toast(res.error ?? "Couldn't rename.", { tone: "error" });
      return;
    }
    router.refresh();
  }

  if (editing) {
    return (
      <input
        autoFocus
        defaultValue={shown ?? ""}
        maxLength={200}
        placeholder="Untitled"
        aria-label="Title"
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => save(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save(e.currentTarget.value);
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            finished.current = true;
            setEditing(false);
          }
        }}
        className="mt-1 w-full border-b border-ink bg-transparent font-serif text-4xl leading-tight tracking-tight outline-none"
      />
    );
  }
  return (
    <h1 className="mt-1 font-serif text-4xl leading-tight tracking-tight">
      <button
        type="button"
        onClick={() => {
          finished.current = false;
          setEditing(true);
        }}
        title="Click to rename"
        className="cursor-text text-left decoration-line-strong decoration-1 underline-offset-8 hover:underline"
      >
        {shown || fallback}
      </button>
    </h1>
  );
}

/** Tags with a quiet "edit" that turns them into a suggesting tag field. */
export function InlineTags({
  entryId,
  tags,
  suggestions,
  tagHref,
}: {
  entryId: string;
  tags: string[];
  suggestions: string[];
  /** Tag links go to `${tagHref}${encodeURIComponent(tag)}`. */
  tagHref: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [shown, setShown] = useState(tags);
  const [draft, setDraft] = useState("");

  async function save() {
    setEditing(false);
    const before = shown;
    const next = [...new Set(draft.split(/[,#\n]/).map((t) => t.trim().toLowerCase().slice(0, 40)).filter(Boolean))].sort();
    if (next.join() === before.join()) return;
    setShown(next);
    const res = await updateEntryField(entryId, { tags: draft }).catch(
      () => ({ ok: false as const, error: "Couldn't reach the server.", value: undefined }),
    );
    if (!res.ok) {
      setShown(before);
      toast(res.error ?? "Couldn't save tags.", { tone: "error" });
      return;
    }
    if (Array.isArray(res.value)) setShown(res.value);
    router.refresh();
  }

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setEditing(false);
          }
        }}
        className="space-y-2"
      >
        <TagInput autoFocus value={draft} onChange={setDraft} suggestions={suggestions} placeholder="typography, wip" />
        <div className="flex gap-3 text-xs">
          <button className="btn px-2.5 py-1 text-xs">Save tags</button>
          <button type="button" className="link-quiet" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((t) => (
        <Link key={t} href={`${tagHref}${encodeURIComponent(t)}`} className="border border-line px-2 py-0.5 text-xs text-muted hover:border-ink hover:text-ink">
          #{t}
        </Link>
      ))}
      <button
        type="button"
        onClick={() => {
          setDraft(shown.length ? shown.join(", ") + ", " : "");
          setEditing(true);
        }}
        className="eyebrow link-quiet px-1 text-[10px]"
      >
        {shown.length ? "Edit tags" : "+ Add tags"}
      </button>
    </div>
  );
}
