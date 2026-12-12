import Link from "next/link";

export type CollectionCard = {
  id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  count: number;
  covers: string[];
};

/** Collections as lettered car-park zones, each with up to three thumbnails. */
export function CollectionList({
  collections,
  hrefFor,
  showVisibility,
}: {
  collections: CollectionCard[];
  hrefFor: (id: string) => string;
  showVisibility?: boolean;
}) {
  return (
    <div className="zones grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {collections.map((c) => (
        <Link key={c.id} href={hrefFor(c.id)} className="group block">
          <div className="flex items-stretch border-2 border-b-0 border-line-strong bg-surface transition-colors group-hover:border-accent">
            <span aria-hidden className="zone-no flex items-center bg-accent px-2.5 font-display text-2xl text-on-accent" />
            <p className="min-w-0 flex-1 px-3 pt-2 pb-1.5 font-display text-2xl break-words">{c.title}</p>
            <p className="eyebrow flex shrink-0 items-center px-3">
              {c.count}
              {showVisibility && !c.is_public && " · private"}
            </p>
          </div>
          <div className="grid aspect-[4/3] grid-cols-3 gap-1 overflow-hidden border-2 border-line-strong bg-paper p-1 transition-colors group-hover:border-accent">
            {c.covers.length ? (
              c.covers.slice(0, 3).map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={src}
                  alt=""
                  loading="lazy"
                  className={`h-full w-full object-cover ${i === 0 ? "col-span-2 row-span-2" : ""}`}
                />
              ))
            ) : (
              <div className="eyebrow col-span-3 flex items-center justify-center">Empty</div>
            )}
          </div>
          {c.description && <p className="mt-2 line-clamp-2 text-xs text-muted">{c.description}</p>}
        </Link>
      ))}
    </div>
  );
}
