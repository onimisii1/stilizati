import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteCollection, removeFromCollection, setCollectionCover, updateCollection } from "@/app/actions/collections";
import { ArrangeList } from "@/components/ArrangeList";
import { CollectionForm } from "@/components/CollectionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EntryCard } from "@/components/EntryCard";
import { FilterBar } from "@/components/FilterBar";
import { LightboxScope } from "@/components/Lightbox";
import { isUuid, queryEntries, readFilters, withUrls, GRID_URLS } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return {};
  const { supabase } = await getUser();
  const { data } = await supabase.from("collections").select("title").eq("id", id).maybeSingle();
  return data ? { title: data.title } : {};
}

export default async function VaultCollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await getUser();
  const { data: collection } = await supabase
    .from("collections")
    .select("id, title, description, is_public, cover_entry_id")
    .eq("id", id)
    .eq("user_id", user!.id)
    .single();
  if (!collection) notFound();

  const sp = await searchParams;
  const arranging = sp.arrange === "1";
  // Arranging works on the whole collection, so it ignores the filters.
  const filters = arranging ? { collection: id } : { ...readFilters(sp), collection: id };
  const [{ entries }, { data: profile }] = await Promise.all([
    queryEntries(supabase, user!.id, filters, { limit: 500 }),
    supabase.from("profiles").select("username, is_public").eq("id", user!.id).single(),
  ]);
  const views = await withUrls(supabase, entries, GRID_URLS);
  const tags = [...new Set(entries.flatMap((e) => e.tags))].sort();
  const hiddenCount = views.filter((e) => !e.is_public).length;
  const cover = views.find((e) => e.id === collection.cover_entry_id);

  return (
    <main className="grid gap-12 pt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <Link href="/vault/collections" className="eyebrow link-quiet">
          ← Collections
        </Link>
        <div className="mt-2 mb-5 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-serif text-5xl tracking-tight">{collection.title}</h1>
          {!arranging && (
            <div className="flex shrink-0 gap-2">
              {views.length > 1 && (
                <Link href={`/vault/collections/${id}?arrange=1`} className="btn btn-ghost">
                  Arrange
                </Link>
              )}
              <Link href={`/vault/new?collection=${id}`} className="btn btn-ghost">
                + Add entry here
              </Link>
            </div>
          )}
        </div>
        {collection.description && <p className="mb-6 max-w-2xl text-muted">{collection.description}</p>}

        {arranging ? (
          <ArrangeList collectionId={id} entries={views} />
        ) : (
          <>
            <FilterBar tags={tags} showVisibility />
            <div className="mt-8">
              {views.length ? (
                <LightboxScope entries={views} hrefBase="/vault/entries/">
                <div className="masonry">
                  {views.map((e) => {
                    const isCover = e.id === collection.cover_entry_id;
                    return (
                      <div key={e.id} className="group/item relative">
                        <EntryCard entry={e} href={`/vault/entries/${e.id}`} showVisibility />
                        {isCover && <span className="eyebrow absolute top-2 left-2 bg-accent px-1.5 py-0.5 text-[10px] text-ink">Cover</span>}
                        <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-focus-within/item:opacity-100 group-hover/item:opacity-100">
                          <form action={setCollectionCover.bind(null, id, isCover ? null : e.id)}>
                            <button className="eyebrow bg-paper/90 px-1.5 py-0.5 text-[10px] hover:text-ink">
                              {isCover ? "Unset cover" : "Set as cover"}
                            </button>
                          </form>
                          <form action={removeFromCollection.bind(null, id, e.id)}>
                            <button className="eyebrow bg-paper/90 px-1.5 py-0.5 text-[10px] hover:text-ink" title="Remove from collection (keeps the entry)">
                              Remove
                            </button>
                          </form>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </LightboxScope>
              ) : (
                <p className="py-16 text-muted">Nothing in this collection yet. Add entries from their edit page, or add a new one here.</p>
              )}
            </div>
          </>
        )}
      </div>

      <aside className="space-y-8 lg:border-l lg:border-line lg:pl-8">
        <div>
          <p className="eyebrow mb-4">Collection settings</p>
          <CollectionForm action={updateCollection.bind(null, id)} collection={collection} submitLabel="Save" />
        </div>
        <div className="text-xs text-muted">
          <p className="eyebrow mb-1">Cover</p>
          {cover ? (
            <p>
              “{cover.title ?? "Untitled"}”{!cover.is_public && collection.is_public && " is private, so visitors see the next public entry instead"}.
            </p>
          ) : (
            <p>Automatic: the first entries in order. Hover an entry and choose “Set as cover”.</p>
          )}
        </div>
        {collection.is_public && hiddenCount > 0 && (
          <p className="text-xs text-muted">
            {hiddenCount} private {hiddenCount === 1 ? "entry is" : "entries are"} hidden from visitors.
          </p>
        )}
        {collection.is_public && profile?.is_public && (
          <Link href={`/${profile.username}/collections/${id}`} className="eyebrow link-quiet block">
            View public page ↗
          </Link>
        )}
        <form action={deleteCollection.bind(null, id)} className="border-t border-line pt-6">
          <ConfirmButton message="Delete this collection? Its entries stay in your vault." className="btn btn-danger">
            Delete collection
          </ConfirmButton>
        </form>
      </aside>
    </main>
  );
}
