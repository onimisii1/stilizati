"use server";

import { isUuid, queryEntries, withUrls, GRID_URLS, type EntryFilters } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";
import type { EntryView } from "@/lib/types";

export type GridScope = { ownerId: string; publicOnly: boolean };

/**
 * The next page of a grid, for infinite scroll. Runs as the visitor, so RLS
 * decides what comes back; a vault (non-public) scope is only served to its
 * owner.
 */
export async function loadEntriesPage(
  scope: GridScope,
  filters: EntryFilters,
  offset: number,
): Promise<{ entries: EntryView[]; hasMore: boolean }> {
  const { supabase, user } = await getUser();
  if (!isUuid(scope.ownerId) || !Number.isInteger(offset) || offset < 0) return { entries: [], hasMore: false };
  const publicOnly = scope.publicOnly || user?.id !== scope.ownerId;
  const page = await queryEntries(supabase, scope.ownerId, filters, { publicOnly, offset });
  return { entries: await withUrls(supabase, page.entries, GRID_URLS), hasMore: page.hasMore };
}
