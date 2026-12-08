import Link from "next/link";

export type CollectionCard = {
  id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  count: number;
  covers: string[];
};

/** Collections as quiet cards with up to three thumbnails. */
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
    <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {collections.map((c) => (
        <Link key={c.id} href={hrefFor(c.id)} className="group block">
          <div className="grid aspect-[4/3] grid-cols-3 gap-1 overflow-hidden border border-line bg-surface p-1 group-hover:border-line-strong">
            {c.covers.length ? (
              c.covers.slice(0, 3).map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={src} alt="" loading="lazy" className={`h-full w-full object-cover ${i === 0 ? "col-span-2 row-span-2" : ""}`} />
              ))
            ) : (
              <div className="eyebrow col-span-3 flex items-center justify-center">Empty</div>
            )}
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <p className="font-serif text-2xl leading-tight">{c.title}</p>
            <p className="eyebrow shrink-0">
              {c.count}
              {showVisibility && !c.is_public && " · private"}
            </p>
          </div>
          {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>}
        </Link>
      ))}
    </div>
  );
}
