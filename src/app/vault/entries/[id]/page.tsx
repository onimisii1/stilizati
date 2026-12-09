import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteEntry, processEntryImage, setEntryVisibility } from "@/app/actions/entries";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EntryDetail } from "@/components/EntryDetail";
import { EntryForm } from "@/components/EntryForm";
import { entryLabel, isUuid, withUrls } from "@/lib/entries";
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
    const [withImage] = await withUrls(supabase, [entry], { display: true });
    return (
      <main className="pt-6">
        <p className="eyebrow">Editing</p>
        <h1 className="mb-8 font-serif text-5xl tracking-tight">{entry.title ?? "Untitled"}</h1>
        <EntryForm entry={entry} collections={collections ?? []} entryCollectionIds={inCollections} imageUrl={withImage.displayUrl} />
      </main>
    );
  }

  const [view] = await withUrls(supabase, [entry], { display: true, original: true });
  const boards = (collections ?? []).filter((c) => inCollections.includes(c.id));

  return (
    <main>
      <Link href="/vault" className="eyebrow link-quiet">
        ← Vault
      </Link>
      <EntryDetail
        entry={view}
        tagHref={(t) => `/vault?tag=${encodeURIComponent(t)}`}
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

            <div className="flex items-center justify-between gap-3">
              <div className="text-sm">
                <p>{entry.is_public ? "Public" : "Private"}</p>
                <p className="text-xs text-muted">
                  {entry.is_public
                    ? profile?.is_public
                      ? "Shown on your profile."
                      : "Will show once your profile is public."
                    : "Only you can see this."}
                </p>
              </div>
              <form action={setEntryVisibility.bind(null, entry.id, !entry.is_public)}>
                <button className="btn btn-ghost">{entry.is_public ? "Make private" : "Make public"}</button>
              </form>
            </div>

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
              <form action={deleteEntry.bind(null, entry.id)}>
                <ConfirmButton message="Delete this entry and its files? This can't be undone." className="btn btn-danger">
                  Delete
                </ConfirmButton>
              </form>
            </div>
          </div>
        }
      />
    </main>
  );
}
