import Link from "next/link";
import { notFound } from "next/navigation";
import { processEntryImage } from "@/app/actions/entries";
import { DeleteEntryButton } from "@/components/DeleteEntryButton";
import { EntryDetail } from "@/components/EntryDetail";
import { EntryForm } from "@/components/EntryForm";
import { InlineTags, InlineTitle } from "@/components/InlineEdit";
import { VisibilitySwitch } from "@/components/VisibilitySwitch";
import { entryLabel, isUuid, tagsFor, withUrls } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";
import type { Entry } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return {};
  const { supabase } = await getUser();
  const { data } = await supabase.from("entries").select("title, kind, url, body").eq("id", id).maybeSingle();
  return data ? { title: entryLabel(data) } : {};
}

export default async function VaultEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  if (!isUuid(id)) notFound();

  const { supabase, user } = await getUser();
  const { data } = await supabase.from("entries").select("*").eq("id", id).eq("user_id", user!.id).single();
  if (!data) notFound();
  const entry = data as Entry;

  const [{ data: collections }, { data: memberships }, { data: profile }] = await Promise.all([
    supabase.from("collections").select("id, title, is_public").eq("user_id", user!.id).order("title"),
    supabase.from("collection_entries").select("collection_id").eq("entry_id", id),
    supabase.from("profiles").select("username, is_public").eq("id", user!.id).single(),
  ]);
  const inCollections = (memberships ?? []).map((m) => m.collection_id as string);

  if (edit) {
    const [[withImage], allTags] = await Promise.all([withUrls(supabase, [entry], { display: true }), tagsFor(supabase, user!.id)]);
    return (
      <main className="pt-6">
        <p className="eyebrow">Editing</p>
        <h1 className="mb-8 font-serif text-5xl tracking-tight">{entry.title ?? "Untitled"}</h1>
        <EntryForm entry={entry} collections={collections ?? []} entryCollectionIds={inCollections} imageUrl={withImage.displayUrl} allTags={allTags} />
      </main>
    );
  }

  const [[view], allTags] = await Promise.all([withUrls(supabase, [entry], { display: true, original: true }), tagsFor(supabase, user!.id)]);
  const boards = (collections ?? []).filter((c) => inCollections.includes(c.id));

  return (
    <main>
      <Link href="/vault" className="eyebrow link-quiet">
        ← Vault
      </Link>
      <EntryDetail
        entry={view}
        tagHref={(t) => `/vault?tag=${encodeURIComponent(t)}`}
        titleSlot={<InlineTitle key={`t-${entry.updated_at}`} entryId={entry.id} title={entry.title} fallback={entryLabel(entry)} />}
        tagsSlot={<InlineTags key={`g-${entry.updated_at}`} entryId={entry.id} tags={entry.tags} suggestions={allTags} tagHref="/vault?tag=" />}
        aside={
          <div className="space-y-6 border-t border-line pt-6">
            {boards.length > 0 && (
              <div>
                <p className="eyebrow mb-2">In collections</p>
                <ul className="space-y-1 text-sm">
                  {boards.map((c) => (
                    <li key={c.id}>
                      <Link href={`/vault/collections/${c.id}`} className="underline-offset-4 hover:underline">
                        {c.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <VisibilitySwitch entryId={entry.id} isPublic={entry.is_public} profilePublic={!!profile?.is_public} />

            {entry.is_public && profile?.is_public && (
              <Link href={`/${profile.username}/entries/${entry.id}`} className="eyebrow link-quiet block">
                View public page ↗
              </Link>
            )}

            {entry.image_status === "failed" && (
              <form
                action={async () => {
                  "use server";
                  await processEntryImage(entry.id);
                }}
              >
                <button className="btn btn-ghost w-full">Retry thumbnails</button>
              </form>
            )}

            <div className="flex gap-2">
              <Link href={`/vault/entries/${entry.id}?edit=1`} className="btn flex-1">
                Edit
              </Link>
              <DeleteEntryButton entryId={entry.id} label={entryLabel(entry)} />
            </div>
          </div>
        }
      />
    </main>
  );
}
