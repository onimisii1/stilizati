import { EntryForm } from "@/components/EntryForm";
import { isUuid, tagsFor } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";
import type { EntryKind } from "@/lib/types";

export const metadata = { title: "New entry" };

const KINDS: EntryKind[] = ["image", "text", "link", "sketch"];

export default async function NewEntryPage({ searchParams }: { searchParams: Promise<{ kind?: string; collection?: string }> }) {
  const { kind, collection } = await searchParams;
  const { supabase, user } = await getUser();
  const [{ data: collections }, allTags] = await Promise.all([
    supabase.from("collections").select("id, title, is_public").eq("user_id", user!.id).order("title"),
    tagsFor(supabase, user!.id),
  ]);

  return (
    <main className="pt-6">
      <p className="eyebrow">New entry</p>
      <h1 className="mb-8 font-serif text-5xl tracking-tight">Add to the vault</h1>
      <EntryForm
        collections={collections ?? []}
        allTags={allTags}
        initialKind={KINDS.includes(kind as EntryKind) ? (kind as EntryKind) : "image"}
        initialCollectionId={isUuid(collection) ? collection : undefined}
      />
    </main>
  );
}
