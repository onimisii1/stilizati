import type { SupabaseClient } from "@supabase/supabase-js";
import type { CollectionCard } from "@/components/CollectionList";
import { BUCKET } from "@/lib/entries";

type Row = {
  id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  cover_entry_id: string | null;
  collection_entries: {
    entry_id: string;
    added_at: string;
    position: number | null;
    entries: { is_public: boolean; thumb_path: string | null } | null;
  }[];
};

/**
 * Collections with entry counts and cover thumbnails. Entries come through
 * RLS, so for visitors only public entries are counted or shown; `publicOnly`
 * applies the same rule when the owner previews their profile. A private
 * cover is skipped the same way, so it can't leak onto a public card.
 */
export async function collectionCards(
  supabase: SupabaseClient,
  userId: string,
  opts: { publicOnly?: boolean } = {},
): Promise<CollectionCard[]> {
  let query = supabase
    .from("collections")
    .select("id, title, description, is_public, cover_entry_id, collection_entries(entry_id, added_at, position, entries(is_public, thumb_path))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (opts.publicOnly) query = query.eq("is_public", true);
  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as Row[];
  const cards = rows.map((c) => {
    const items = c.collection_entries
      .filter((ce) => ce.entries && (!opts.publicOnly || ce.entries.is_public))
      // Same order as the collection page: manual position first, then newest.
      .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || b.added_at.localeCompare(a.added_at));
    // A chosen cover leads, if this viewer can see it.
    const coverAt = items.findIndex((i) => i.entry_id === c.cover_entry_id);
    if (coverAt > 0) items.unshift(...items.splice(coverAt, 1));
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      is_public: c.is_public,
      count: items.length,
      coverPaths: items.map((i) => i.entries!.thumb_path).filter((p): p is string => !!p).slice(0, 3),
    };
  });

  const paths = cards.flatMap((c) => c.coverPaths);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return cards.map(({ coverPaths, ...c }) => ({
    ...c,
    covers: coverPaths.map((p) => urls.get(p)).filter((u): u is string => !!u),
  }));
}
