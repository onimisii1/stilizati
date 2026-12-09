import type { SupabaseClient } from "@supabase/supabase-js";
import type { Metadata } from "next";

/** Open Graph + Twitter card tags; the image is served by /og/[entryId]. */
export function shareMeta({ title, description, imageEntryId }: { title: string; description?: string | null; imageEntryId?: string | null }): Metadata {
  const images = imageEntryId ? [{ url: `/og/${imageEntryId}`, alt: title }] : undefined;
  return {
    title,
    description: description ?? undefined,
    openGraph: { title, description: description ?? undefined, siteName: "Stilizati", type: "website", images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description: description ?? undefined, images: images?.map((i) => i.url) },
  };
}

/**
 * The entry that should represent a profile or collection when shared: the
 * collection's chosen cover if it's public, else the newest (or first, in a
 * collection) public image. Uses the visitor's client, so RLS keeps it public.
 */
export async function shareImageEntry(
  supabase: SupabaseClient,
  ownerId: string,
  collection?: { id: string; cover_entry_id: string | null },
): Promise<string | null> {
  if (collection?.cover_entry_id) {
    const { data } = await supabase
      .from("entries")
      .select("id")
      .eq("id", collection.cover_entry_id)
      .eq("is_public", true)
      .not("display_path", "is", null)
      .maybeSingle();
    if (data) return data.id;
  }
  if (collection) {
    const { data } = await supabase
      .from("collection_entries")
      .select("entry_id, entries!inner(is_public, display_path)")
      .eq("collection_id", collection.id)
      .eq("entries.is_public", true)
      .not("entries.display_path", "is", null)
      .order("position", { ascending: true, nullsFirst: false })
      .order("added_at", { ascending: false })
      .limit(1);
    return (data?.[0]?.entry_id as string | undefined) ?? null;
  }
  const { data } = await supabase
    .from("entries")
    .select("id")
    .eq("user_id", ownerId)
    .eq("is_public", true)
    .not("display_path", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  return data?.[0]?.id ?? null;
}
