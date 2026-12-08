import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry, EntryKind, EntryView } from "@/lib/types";
import { BUCKET_NAME } from "@/lib/upload";

export const BUCKET = BUCKET_NAME;
const SIGNED_URL_SECONDS = 60 * 60;

export type EntryFilters = {
  q?: string;
  tag?: string;
  kind?: string;
  visibility?: string;
  collection?: string;
};

export function readFilters(sp: Record<string, string | string[] | undefined>): EntryFilters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  return {
    q: one("q"),
    tag: one("tag"),
    kind: one("kind"),
    visibility: one("visibility"),
    collection: one("collection"),
  };
}

const KINDS: EntryKind[] = ["image", "text", "link", "sketch"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: string | undefined): v is string {
  return !!v && UUID.test(v);
}

/**
 * Query entries for one owner with the vault/profile filters applied.
 * `publicOnly` is used by the public profile, so the owner sees exactly what
 * visitors see; RLS enforces the same rule for everyone else regardless.
 */
export async function queryEntries(
  supabase: SupabaseClient,
  userId: string,
  filters: EntryFilters,
  opts: { publicOnly?: boolean; limit?: number } = {},
): Promise<Entry[]> {
  const inCollection = isUuid(filters.collection);
  let query = supabase
    .from("entries")
    .select(inCollection ? "*, collection_entries!inner(collection_id)" : "*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 300);

  if (opts.publicOnly) query = query.eq("is_public", true);
  if (inCollection) query = query.eq("collection_entries.collection_id", filters.collection!);
  if (filters.q) query = query.ilike("search_text", `%${escapeLike(filters.q.toLowerCase())}%`);
  if (filters.tag) query = query.contains("tags", [filters.tag.toLowerCase()]);
  if (filters.kind && KINDS.includes(filters.kind as EntryKind)) query = query.eq("kind", filters.kind);
  if (!opts.publicOnly && filters.visibility === "public") query = query.eq("is_public", true);
  if (!opts.publicOnly && filters.visibility === "private") query = query.eq("is_public", false);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Entry[];
}

function escapeLike(s: string) {
  return s.replace(/[\\%_*]/g, (c) => `\\${c}`);
}

/** All distinct tags across an owner's entries, most used first. */
export async function tagsFor(supabase: SupabaseClient, userId: string, publicOnly = false) {
  let query = supabase.from("entries").select("tags").eq("user_id", userId);
  if (publicOnly) query = query.eq("is_public", true);
  const { data } = await query;
  const counts = new Map<string, number>();
  for (const row of data ?? []) for (const t of row.tags as string[]) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

/**
 * Swap storage paths for signed URLs in one round trip. Signing runs as the
 * requesting user, so Storage RLS decides whether each file may be seen.
 */
export async function withUrls(
  supabase: SupabaseClient,
  entries: Entry[],
  which: { thumb?: boolean; display?: boolean; original?: boolean } = { thumb: true },
): Promise<EntryView[]> {
  const paths = new Set<string>();
  for (const e of entries) {
    if (which.thumb && e.thumb_path) paths.add(e.thumb_path);
    if (which.display && e.display_path) paths.add(e.display_path);
    if (which.original && e.image_path) paths.add(e.image_path);
  }
  const urls = new Map<string, string>();
  if (paths.size) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls([...paths], SIGNED_URL_SECONDS);
    for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return entries.map((e) => ({
    ...e,
    thumbUrl: (e.thumb_path && urls.get(e.thumb_path)) || null,
    displayUrl: (e.display_path && urls.get(e.display_path)) || null,
    originalUrl: (e.image_path && urls.get(e.image_path)) || null,
  }));
}

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[,#\n]/)
        .map((t) => t.trim().toLowerCase().slice(0, 40))
        .filter(Boolean),
    ),
  ].slice(0, 30);
}

export function hostOf(url: string | null) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function entryLabel(e: Pick<Entry, "title" | "kind" | "url" | "body">) {
  if (e.title) return e.title;
  if (e.kind === "link") return hostOf(e.url);
  if (e.kind === "text" && e.body) return e.body.slice(0, 60);
  return "Untitled";
}
