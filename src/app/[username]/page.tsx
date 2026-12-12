import type { Metadata } from "next";
import Link from "next/link";
import { CollectionList } from "@/components/CollectionList";
import { FilterBar } from "@/components/FilterBar";
import { InfiniteGrid } from "@/components/InfiniteGrid";
import { collectionCards } from "@/lib/collections";
import { queryEntries, readFilters, tagsFor, withUrls, GRID_URLS } from "@/lib/entries";
import { loadPublicProfile } from "@/lib/profiles";
import { shareImageEntry, shareMeta } from "@/lib/share";

type Props = {
  params: Promise<{ username: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const { supabase, profile } = await loadPublicProfile(username);
  return shareMeta({
    title: profile.display_name ?? profile.username,
    description: profile.bio,
    imageEntryId: await shareImageEntry(supabase, profile.id),
  });
}

export default async function PublicProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  const { supabase, profile } = await loadPublicProfile(username);
  const sp = await searchParams;
  const filters = readFilters(sp);
  const view = sp.view === "collections" ? "collections" : "work";

  const [page, tags, collections] = await Promise.all([
    view === "work" ? queryEntries(supabase, profile.id, filters, { publicOnly: true }) : Promise.resolve({ entries: [], hasMore: false }),
    tagsFor(supabase, profile.id, true),
    collectionCards(supabase, profile.id, { publicOnly: true }),
  ]);
  const views = await withUrls(supabase, page.entries, GRID_URLS);

  return (
    <main>
      <section data-level="P3" className="level-head grid gap-6 border-b border-line pt-10 pb-10 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <h1 className="font-display text-6xl leading-none md:text-7xl">{profile.display_name ?? profile.username}</h1>
          <p className="eyebrow mt-3">@{profile.username}</p>
        </div>
        <div className="self-end text-sm">
          {profile.bio && <p className="leading-relaxed whitespace-pre-wrap">{profile.bio}</p>}
          {profile.website && (
            <a href={profile.website} target="_blank" rel="noreferrer nofollow" className="eyebrow link-quiet mt-3 inline-block">
              {profile.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗
            </a>
          )}
        </div>
      </section>

      <nav className="flex gap-2 pt-6 pb-4">
        <Link href={`/${profile.username}`} className="sign" aria-current={view === "work" ? "page" : undefined}>
          <b>Bays</b>
          <span>Work</span>
        </Link>
        <Link href={`/${profile.username}?view=collections`} className="sign" aria-current={view === "collections" ? "page" : undefined}>
          <b>{collections.length}</b>
          <span>Collections</span>
        </Link>
      </nav>

      {view === "work" ? (
        <>
          <FilterBar tags={tags} />
          <div className="mt-8">
            <InfiniteGrid
              key={JSON.stringify(filters)}
              initial={views}
              initialHasMore={page.hasMore}
              scope={{ ownerId: profile.id, publicOnly: true }}
              filters={filters}
              hrefBase={`/${profile.username}/entries/`}
              empty="No public work yet."
            />
          </div>
        </>
      ) : (
        <div className="mt-8">
          {collections.length ? (
            <CollectionList collections={collections} hrefFor={(id) => `/${profile.username}/collections/${id}`} />
          ) : (
            <p className="py-24 text-center text-muted">No public collections yet.</p>
          )}
        </div>
      )}
    </main>
  );
}
