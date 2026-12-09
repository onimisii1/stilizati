import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { BUCKET, isUuid } from "@/lib/entries";
import { env } from "@/lib/env";

/**
 * Permanently remove entries that have sat in the trash for over 10 minutes:
 * their files through the Storage API, then the rows (RPCs limited to the
 * caller's own entries).
 *
 * Called from after() in the vault layout, where request cookies can no longer
 * be read, so it takes the user's access token, captured while rendering.
 */
export async function purgeTrash(accessToken: string, userId: string) {
  const supabase = createSupabase(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { data: due } = await supabase.rpc("trashed_entries_due");
  const ids = ((due ?? []) as string[]).filter(isUuid);
  if (!ids.length) return;
  const bucket = supabase.storage.from(BUCKET);
  for (let i = 0; i < ids.length; i += 10) {
    const lists = await Promise.all(ids.slice(i, i + 10).map((id) => bucket.list(`${userId}/${id}`)));
    const paths = lists.flatMap((l, j) => (l.data ?? []).map((f) => `${userId}/${ids[i + j]}/${f.name}`));
    if (paths.length && (await bucket.remove(paths)).error) return; // try again next visit
  }
  await supabase.rpc("purge_entries", { ids });
}
