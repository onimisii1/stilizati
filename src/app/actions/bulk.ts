"use server";

import { revalidatePath } from "next/cache";
import { BUCKET, isUuid, parseTags, withUrls } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";
import type { Entry, EntryView } from "@/lib/types";

const MAX = 200;

function cleanIds(ids: unknown): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX) return null;
  const out = [...new Set(ids.map(String))];
  return out.every(isUuid) ? out : null;
}

/** Fresh, render-ready copies of entries (signed thumb + display URLs). RLS decides what comes back. */
export async function getEntryViews(ids: string[]): Promise<EntryView[]> {
  const clean = cleanIds(ids);
  if (!clean) return [];
  const { supabase } = await getUser();
  const { data } = await supabase.from("entries").select("*").in("id", clean);
  const byId = new Map((data as Entry[] | null)?.map((e) => [e.id, e]) ?? []);
  const ordered = clean.map((id) => byId.get(id)).filter((e): e is Entry => !!e);
  return withUrls(supabase, ordered, { thumb: true, display: true });
}

export type BulkOp =
  | { type: "visibility"; isPublic: boolean }
  | { type: "addTags"; tags: string }
  | { type: "addToCollection"; collectionId: string }
  | { type: "delete" };

/**
 * Apply one change to many of the signed-in user's entries. Every query is
 * also limited to user_id = me; RLS would refuse anything else anyway.
 */
export async function bulkEntries(ids: string[], op: BulkOp): Promise<{ ok: boolean; error?: string; count?: number }> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  const clean = cleanIds(ids);
  if (!clean) return { ok: false, error: `Select between 1 and ${MAX} entries.` };

  const done = (count: number) => {
    revalidatePath("/vault", "layout");
    return { ok: true, count };
  };

  switch (op?.type) {
    case "visibility": {
      const { data, error } = await supabase
        .from("entries")
        .update({ is_public: !!op.isPublic })
        .in("id", clean)
        .eq("user_id", user.id)
        .select("id");
      return error ? { ok: false, error: error.message } : done(data.length);
    }

    case "addTags": {
      const add = parseTags(op.tags);
      if (!add.length) return { ok: false, error: "Type at least one tag." };
      const { data: rows, error } = await supabase.from("entries").select("id, tags").in("id", clean).eq("user_id", user.id);
      if (error) return { ok: false, error: error.message };
      // Tags differ per entry, so each gets its own update; the DB trigger normalises them.
      const results = await Promise.all(
        (rows ?? []).map((r) =>
          supabase
            .from("entries")
            .update({ tags: [...(r.tags as string[]), ...add].slice(0, 30) })
            .eq("id", r.id)
            .eq("user_id", user.id),
        ),
      );
      const failed = results.find((r) => r.error);
      return failed?.error ? { ok: false, error: failed.error.message } : done(rows?.length ?? 0);
    }

    case "addToCollection": {
      if (!isUuid(op.collectionId)) return { ok: false, error: "Pick a collection." };
      const { data: col } = await supabase.from("collections").select("id").eq("id", op.collectionId).eq("user_id", user.id).maybeSingle();
      if (!col) return { ok: false, error: "Collection not found." };
      const { data: existing } = await supabase.from("collection_entries").select("entry_id").eq("collection_id", col.id).in("entry_id", clean);
      const have = new Set((existing ?? []).map((r) => r.entry_id as string));
      const rows = clean.filter((id) => !have.has(id)).map((entry_id) => ({ collection_id: col.id, entry_id }));
      if (rows.length) {
        const { error } = await supabase.from("collection_entries").insert(rows);
        if (error) return { ok: false, error: error.message };
      }
      return done(rows.length);
    }

    case "delete": {
      const { data: owned } = await supabase.from("entries").select("id").in("id", clean).eq("user_id", user.id);
      const mine = (owned ?? []).map((r) => r.id as string);
      const bucket = supabase.storage.from(BUCKET);
      // Files first (a row's files can't be found once it's gone), ten folders at a time.
      for (let i = 0; i < mine.length; i += 10) {
        const lists = await Promise.all(mine.slice(i, i + 10).map((id) => bucket.list(`${user.id}/${id}`)));
        const paths = lists.flatMap((l, j) => (l.data ?? []).map((f) => `${user.id}/${mine[i + j]}/${f.name}`));
        if (paths.length) {
          const { error } = await bucket.remove(paths);
          if (error) return { ok: false, error: "Some files couldn't be deleted. Nothing else was removed; try again." };
        }
      }
      const { error } = await supabase.from("entries").delete().in("id", mine).eq("user_id", user.id);
      return error ? { ok: false, error: error.message } : done(mine.length);
    }

    default:
      return { ok: false, error: "Unknown action." };
  }
}
