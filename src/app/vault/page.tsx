import Link from "next/link";
import { FilterBar } from "@/components/FilterBar";
import { InfiniteGrid } from "@/components/InfiniteGrid";
import { queryEntries, readFilters, tagsFor, withUrls, GRID_URLS } from "@/lib/entries";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Vault" };

export default async function VaultPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, user } = await getUser();
  const sp = await searchParams;
  const filters = readFilters(sp);
  const [page, tags, { data: collections }, { count }] = await Promise.all([
    queryEntries(supabase, user!.id, filters),
    tagsFor(supabase, user!.id),
    supabase.from("collections").select("id, title").eq("user_id", user!.id).order("title"),
    supabase.from("entries").select("id", { count: "exact", head: true }).eq("user_id", user!.id),
  ]);
  const views = await withUrls(supabase, page.entries, GRID_URLS);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <main>
      <div data-level="P1" className="level-head flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pt-6 pb-5">
        <div>
          <p className="eyebrow">Level P1 · Your vault</p>
          <h1 className="font-display text-6xl">Everything</h1>
        </div>
        <p className="hidden text-sm text-faint md:block">
          Paste or drop anything to add it · shift-click to select · press ? for shortcuts
        </p>
        <p className="eyebrow flex shrink-0 items-center gap-3 whitespace-nowrap">
          <span className="hidden sm:inline">
            <span className="led led-on mr-1.5" /> Public <span className="led led-off mr-1.5 ml-2" /> Private
          </span>
          <span>
            {count ?? 0} {count === 1 ? "entry" : "entries"}
          </span>
        </p>
      </div>
      {sp.notice === "password-changed" && <p className="mb-4 text-sm text-muted">Your password has been changed.</p>}
      {sp.notice === "shared" && (
        <p className="mb-4 text-sm text-muted">
          Added {Number(sp.added) || 0} from your share sheet, kept private.
          {Number(sp.skipped) > 0 &&
            ` ${Number(sp.skipped)} couldn't be added (only JPEG, PNG, WebP, GIF, AVIF and TIFF up to 30 MB).`}
        </p>
      )}
      {sp.notice === "share-failed" && (
        <p className="mb-4 text-sm text-danger">That share couldn&apos;t be read. Try again, or paste it instead.</p>
      )}
      <FilterBar tags={tags} collections={(collections ?? []).map((c) => ({ value: c.id, label: c.title }))} showVisibility />
      <div className="mt-8">
        <InfiniteGrid
          key={JSON.stringify(filters)}
          initial={views}
          initialHasMore={page.hasMore}
          scope={{ ownerId: user!.id, publicOnly: false }}
          filters={filters}
          hrefBase="/vault/entries/"
          showVisibility
          owner={{ collections: (collections ?? []).map((c) => ({ id: c.id, title: c.title })), tags }}
          empty={
            filtered ? (
              "No entries match these filters."
            ) : (
              <div>
                <p className="font-display text-3xl text-ink">Every bay is empty.</p>
                <p className="mt-2">
                  <Link href="/vault/new" className="underline underline-offset-4">
                    Add your first piece
                  </Link>{" "}
                  — an image, a sketch, a note or a link.
                </p>
              </div>
            )
          }
        />
      </div>
    </main>
  );
}
