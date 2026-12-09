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

export const PAGE_SIZE = 48;

export type EntryPage = { entries: Entry[]; hasMore: boolean };

/**
 * One page of an owner's entries with the vault/profile filters applied.
 * `publicOnly` is used by the public profile, so the owner sees exactly what
 * visitors see; RLS enforces the same rule for everyone else regardless.
 * Filtered to a collection, entries come in the collection's own order.
 */
export async function queryEntries(
  supabase: SupabaseClient,
  userId: string,
  filters: EntryFilters,
  opts: { publicOnly?: boolean; offset?: number; limit?: number } = {},
): Promise<EntryPage> {
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.min(opts.limit ?? PAGE_SIZE, 500);
  const inCollection = isUuid(filters.collection);
  const col = (name: string) => (inCollection ? `entries.${name}` : name);

  // PostgREST builders are typed per table; this one is shared by two shapes.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query: any = inCollection
    ? supabase
        .from("collection_entries")
        .select("position, added_at, entries!inner(*)")
        .eq("collection_id", filters.collection!)
        .order("position", { ascending: true, nullsFirst: false })
        .order("added_at", { ascending: false })
    : supabase.from("entries").select("*").order("created_at", { ascending: false });

  query = query.eq(col("user_id"), userId);
  if (opts.publicOnly) query = query.eq(col("is_public"), true);
  if (filters.q) query = query.ilike(col("search_text"), `%${escapeLike(filters.q.toLowerCase())}%`);
  if (filters.tag) query = query.contains(col("tags"), [filters.tag.toLowerCase()]);
  if (filters.kind && KINDS.includes(filters.kind as EntryKind)) query = query.eq(col("kind"), filters.kind);
  if (!opts.publicOnly && filters.visibility === "public") query = query.eq(col("is_public"), true);
  if (!opts.publicOnly && filters.visibility === "private") query = query.eq(col("is_public"), false);

  // One extra row tells us whether there's another page.
  const { data, error } = await query.range(offset, offset + limit);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown[];
  const entries = (inCollection ? (rows as { entries: Entry }[]).map((r) => r.entries) : rows) as Entry[];
  return { entries: entries.slice(0, limit), hasMore: entries.length > limit };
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

/** Grids sign the display copy too, so the lightbox opens without another round trip. */
export const GRID_URLS = { thumb: true, display: true } as const;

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
