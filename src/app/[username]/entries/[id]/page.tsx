import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EntryDetail } from "@/components/EntryDetail";
import { entryLabel, isUuid, withUrls } from "@/lib/entries";
import { loadPublicProfile } from "@/lib/profiles";
import { shareMeta } from "@/lib/share";
import type { Entry } from "@/lib/types";

type Props = { params: Promise<{ username: string; id: string }> };

async function load({ params }: Props) {
  const { username, id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, profile } = await loadPublicProfile(username);
  // is_public is filtered explicitly so the owner sees what visitors see; RLS enforces it for everyone else.
  const { data } = await supabase
    .from("entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", profile.id)
    .eq("is_public", true)
    .maybeSingle();
  if (!data) notFound();
  return { supabase, profile, entry: data as Entry };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { entry, profile } = await load(props);
  const by = profile.display_name ?? profile.username;
  const description = [entry.medium, entry.made_on?.slice(0, 4), `by ${by}`].filter(Boolean).join(" · ");
  // Every public entry gets a preview: its artwork, or a typographic card for notes and links.
  return shareMeta({ title: `${entryLabel(entry)} · ${by}`, description, imageEntryId: entry.id });
}

export default async function PublicEntryPage(props: Props) {
  const { supabase, profile, entry } = await load(props);
  const [view] = await withUrls(supabase, [entry], { display: true, original: true });

  return (
    <main>
      <Link href={`/${profile.username}`} className="eyebrow link-quiet">
        ← {profile.display_name ?? profile.username}
      </Link>
      <EntryDetail entry={view} tagHref={(t) => `/${profile.username}?tag=${encodeURIComponent(t)}`} />
    </main>
  );
}
