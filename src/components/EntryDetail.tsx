import Link from "next/link";
import { entryLabel, hostOf } from "@/lib/entries";
import type { EntryView } from "@/lib/types";

/** Full view of one entry: the work large, metadata quiet beside it. */
export function EntryDetail({
  entry,
  tagHref,
  aside,
  titleSlot,
  tagsSlot,
}: {
  entry: EntryView;
  tagHref: (tag: string) => string;
  aside?: React.ReactNode;
  /** Owner view: in-place editors replace the plain title and tag list. */
  titleSlot?: React.ReactNode;
  tagsSlot?: React.ReactNode;
}) {
  const meta: [string, React.ReactNode][] = [];
  if (entry.made_on)
    meta.push(["Date", new Date(entry.made_on + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })]);
  if (entry.medium) meta.push(["Medium / tools", entry.medium]);
  if ((entry.kind === "image" || entry.kind === "sketch") && entry.width && entry.height) meta.push(["Dimensions", `${entry.width} × ${entry.height} px`]);

  return (
    <article className="grid gap-10 pt-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <Media entry={entry} />
      </div>
      <aside className="space-y-7 lg:sticky lg:top-6 lg:self-start">
        <div>
          <p className="eyebrow">{entry.kind === "text" ? "Note" : entry.kind}</p>
          {titleSlot ?? <h1 className="mt-1 font-serif text-4xl leading-tight tracking-tight">{entryLabel(entry)}</h1>}
        </div>
        {meta.length > 0 && (
          <dl className="divide-y divide-line border-y border-line text-sm">
            {meta.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {entry.process_notes && (
          <div>
            <p className="eyebrow mb-2">Process</p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{entry.process_notes}</p>
          </div>
        )}
        {tagsSlot ??
          (entry.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {entry.tags.map((t) => (
              <Link key={t} href={tagHref(t)} className="border border-line px-2 py-0.5 text-xs text-muted hover:border-ink hover:text-ink">
                #{t}
              </Link>
            ))}
          </div>
          ))}
        {entry.originalUrl && (
          <a href={entry.originalUrl} target="_blank" rel="noreferrer" className="eyebrow link-quiet block">
            View original ↗
          </a>
        )}
        {aside}
      </aside>
    </article>
  );
}

function Media({ entry }: { entry: EntryView }) {
  if (entry.kind === "image" || entry.kind === "sketch") {
    if (!entry.displayUrl) {
      return (
        <div className="eyebrow flex aspect-[4/3] items-center justify-center border border-line bg-surface">
          {entry.image_status === "failed" ? "This image could not be processed" : "Processing…"}
        </div>
      );
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={entry.displayUrl}
        alt={entry.title ?? ""}
        width={entry.width ?? undefined}
        height={entry.height ?? undefined}
        className="mx-auto block h-auto max-h-[85vh] w-auto max-w-full border border-line bg-surface"
      />
    );
  }
  if (entry.kind === "link") {
    return (
      <div className="border border-line bg-surface p-8 md:p-12">
        {entry.displayUrl && (
          <a href={entry.url!} target="_blank" rel="noreferrer nofollow" className="mb-8 block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={entry.displayUrl} alt="" className="block h-auto max-h-[60vh] w-full border border-line object-contain" />
          </a>
        )}
        <a href={entry.url!} target="_blank" rel="noreferrer nofollow" className="group block">
          <p className="eyebrow">↗ {hostOf(entry.url)}</p>
          <p className="mt-6 font-serif text-4xl break-words group-hover:underline md:text-5xl">{entry.title ?? entry.url}</p>
          <p className="mt-3 text-sm break-all text-muted">{entry.url}</p>
        </a>
        {entry.body && <p className="prose-note mt-10 border-t border-line pt-8">{entry.body}</p>}
      </div>
    );
  }
  return (
    <div className="border border-line bg-surface p-8 md:p-14">
      <p className="prose-note mx-auto max-w-2xl">{entry.body}</p>
    </div>
  );
}
