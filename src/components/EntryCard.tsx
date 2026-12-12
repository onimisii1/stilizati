import Link from "next/link";
import { entryLabel, hostOf } from "@/lib/entries";
import type { EntryView } from "@/lib/types";

/** One tile in the masonry grid: a parking bay, numbered in grid order (see .bay-no). */
export function EntryCard({ entry, href, showVisibility }: { entry: EntryView; href: string; showVisibility?: boolean }) {
  return (
    <Link href={href} data-entry-id={entry.id} className="group block">
      <div className="bay">
        <div className="relative overflow-hidden border border-line bg-surface">
          <CardBody entry={entry} />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2">
            <span aria-hidden className="bay-no shrink-0 font-display text-xl leading-none text-accent" />
            <span className="truncate text-xs tracking-wide text-ink uppercase">{entryLabel(entry)}</span>
          </p>
          <p className="eyebrow shrink-0 text-[10px]">
            {showVisibility && (
              <span
                className={`led mr-1.5 ${entry.is_public ? "led-on" : "led-off"}`}
                title={entry.is_public ? "Public: shown on your profile" : "Private: only you can see this"}
                aria-label={entry.is_public ? "Public" : "Private"}
              />
            )}
            {entry.made_on ? entry.made_on.slice(0, 4) : entry.kind}
          </p>
        </div>
        <div aria-hidden className="wheel-stop" />
      </div>
    </Link>
  );
}

/** Reserve the tile's shape and paint the blurred preview until the thumbnail arrives. */
function tileStyle(entry: EntryView): React.CSSProperties {
  return {
    ...(entry.width && entry.height ? { aspectRatio: `${entry.width} / ${entry.height}` } : {}),
    ...(entry.blur_data ? { backgroundImage: `url("${entry.blur_data}")`, backgroundSize: "cover" } : {}),
  };
}

function CardBody({ entry }: { entry: EntryView }) {
  if (entry.kind === "image" || entry.kind === "sketch") {
    if (entry.thumbUrl) {
      return (
        // Plain <img>: thumbnails are already resized WebP, so the Next image optimiser would only add a hop.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={entry.thumbUrl}
          alt={entry.title ?? ""}
          width={entry.width ?? undefined}
          height={entry.height ?? undefined}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full"
          style={tileStyle(entry)}
        />
      );
    }
    return (
      <div className="eyebrow flex aspect-[4/3] items-center justify-center">
        {entry.image_status === "failed" ? "Image failed" : "Processing…"}
      </div>
    );
  }
  if (entry.kind === "link") {
    return (
      <div>
        {entry.thumbUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entry.thumbUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="block h-auto w-full border-b border-line"
            style={tileStyle(entry)}
          />
        )}
        <div className="p-4">
          <p className={`eyebrow ${entry.thumbUrl ? "mb-2" : "mb-6"}`}>↗ {hostOf(entry.url)}</p>
          <p className="font-display text-xl leading-snug">{entry.title ?? entry.url}</p>
          {entry.body && <p className="mt-2 line-clamp-3 text-sm text-muted">{entry.body}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="p-4">
      {entry.title && <p className="eyebrow mb-3">{entry.title}</p>}
      <p className="line-clamp-[10] text-sm leading-relaxed whitespace-pre-wrap text-ink">{entry.body}</p>
    </div>
  );
}

export function EntryGrid({
  entries,
  hrefFor,
  showVisibility,
  empty,
}: {
  entries: EntryView[];
  hrefFor: (e: EntryView) => string;
  showVisibility?: boolean;
  empty?: React.ReactNode;
}) {
  if (!entries.length) return <div className="py-24 text-center text-muted">{empty ?? "Nothing here yet."}</div>;
  return (
    <div className="masonry">
      {entries.map((e) => (
        <EntryCard key={e.id} entry={e} href={hrefFor(e)} showVisibility={showVisibility} />
      ))}
    </div>
  );
}
