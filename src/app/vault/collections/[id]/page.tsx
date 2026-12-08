import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteCollection, removeFromCollection, updateCollection } from "@/app/actions/collections";
import { CollectionForm } from "@/components/CollectionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EntryCard } from "@/components/EntryCard";
import { FilterBar } from "@/components/FilterBar";
import { isUuid, queryEntries, readFilters, withUrls } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";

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
    .select("id, title, description, is_public")
    .eq("id", id)
    .eq("user_id", user!.id)
    .single();
  if (!collection) notFound();

  const filters = { ...readFilters(await searchParams), collection: id };
  const [entries, { data: profile }] = await Promise.all([
    queryEntries(supabase, user!.id, filters),
    supabase.from("profiles").select("username, is_public").eq("id", user!.id).single(),
  ]);
  const views = await withUrls(supabase, entries);
  const tags = [...new Set(entries.flatMap((e) => e.tags))].sort();
  const hiddenCount = views.filter((e) => !e.is_public).length;

  return (
    <main className="grid gap-12 pt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <Link href="/vault/collections" className="eyebrow link-quiet">
          ← Collections
        </Link>
        <div className="mt-2 mb-5 flex items-end justify-between gap-4">
          <h1 className="font-serif text-5xl tracking-tight">{collection.title}</h1>
          <Link href={`/vault/new?collection=${id}`} className="btn btn-ghost shrink-0">
            + Add entry here
          </Link>
        </div>
        {collection.description && <p className="mb-6 max-w-2xl text-muted">{collection.description}</p>}
        <FilterBar tags={tags} showVisibility />
        <div className="mt-8">
          {views.length ? (
            <div className="masonry">
              {views.map((e) => (
                <div key={e.id} className="group/item relative">
                  <EntryCard entry={e} href={`/vault/entries/${e.id}`} showVisibility />
                  <form action={removeFromCollection.bind(null, id, e.id)} className="absolute top-2 right-2 opacity-0 transition-opacity group-hover/item:opacity-100">
                    <button className="eyebrow bg-paper/90 px-1.5 py-0.5 text-[10px] hover:text-ink" title="Remove from collection (keeps the entry)">
                      Remove
                    </button>
                  </form>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-16 text-muted">Nothing in this collection yet. Add entries from their edit page, or add a new one here.</p>
          )}
        </div>
      </div>

      <aside className="space-y-8 lg:border-l lg:border-line lg:pl-8">
        <div>
          <p className="eyebrow mb-4">Collection settings</p>
          <CollectionForm action={updateCollection.bind(null, id)} collection={collection} submitLabel="Save" />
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
