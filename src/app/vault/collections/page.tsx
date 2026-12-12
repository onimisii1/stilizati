import { createCollection } from "@/app/actions/collections";
import { CollectionForm } from "@/components/CollectionForm";
import { CollectionList } from "@/components/CollectionList";
import { collectionCards } from "@/lib/collections";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const { supabase, user } = await getUser();
  const cards = await collectionCards(supabase, user!.id);

  return (
    <main className="grid gap-12 pt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div data-level="P2" className="level-head">
        <p className="eyebrow">Level P2 · Zones</p>
        <h1 className="mb-8 font-display text-6xl">Collections</h1>
        {cards.length ? (
          <CollectionList collections={cards} hrefFor={(id) => `/vault/collections/${id}`} showVisibility />
        ) : (
          <p className="py-16 text-muted">No collections yet. Group work into boards like “Typography”, “Work in progress” or “Final pieces”.</p>
        )}
      </div>
      <aside className="lg:border-l lg:border-line lg:pl-8">
        <p className="eyebrow mb-4">New collection</p>
        <CollectionForm action={createCollection} submitLabel="Create collection" />
      </aside>
    </main>
  );
}
