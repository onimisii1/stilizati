import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EntryGrid } from "@/components/EntryCard";
import { LightboxScope } from "@/components/Lightbox";
import { isUuid, queryEntries, withUrls, GRID_URLS } from "@/lib/entries";
import { loadPublicProfile } from "@/lib/profiles";
import { shareImageEntry, shareMeta } from "@/lib/share";

type Props = { params: Promise<{ username: string; id: string }> };

async function load({ params }: Props) {
  const { username, id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, profile } = await loadPublicProfile(username);
  const { data: collection } = await supabase
    .from("collections")
    .select("id, title, description, cover_entry_id")
    .eq("id", id)
    .eq("user_id", profile.id)
    .eq("is_public", true)
    .maybeSingle();
  if (!collection) notFound();
  return { supabase, profile, collection };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { supabase, collection, profile } = await load(props);
  return shareMeta({
    title: `${collection.title} · ${profile.display_name ?? profile.username}`,
    description: collection.description,
    imageEntryId: await shareImageEntry(supabase, profile.id, collection),
  });
}

export default async function PublicCollectionPage(props: Props) {
  const { supabase, profile, collection } = await load(props);
  const { entries } = await queryEntries(supabase, profile.id, { collection: collection.id }, { publicOnly: true, limit: 500 });
  const views = await withUrls(supabase, entries, GRID_URLS);

  return (
    <main>
      <Link href={`/${profile.username}?view=collections`} className="eyebrow link-quiet">
        ← Collections
      </Link>
      <div className="mt-2 mb-8 border-b border-line pb-8">
        <h1 className="font-serif text-6xl leading-none tracking-tight">{collection.title}</h1>
        {collection.description && <p className="mt-4 max-w-2xl text-muted">{collection.description}</p>}
      </div>
      <LightboxScope entries={views} hrefBase={`/${profile.username}/entries/`}>
        <EntryGrid entries={views} hrefFor={(e) => `/${profile.username}/entries/${e.id}`} empty="Nothing public in this collection yet." />
      </LightboxScope>
    </main>
  );
}
