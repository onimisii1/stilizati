"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ENTRY_KINDS } from "@/lib/types";

type Option = { value: string; label: string };

/** Search box plus filters. State lives in the URL so filtered views can be shared and bookmarked. */
export function FilterBar({
  tags,
  collections,
  showVisibility,
}: {
  tags: string[];
  collections?: Option[];
  showVisibility?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const first = useRef(true);

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  // Debounce typing into the search box.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => set("q", q.trim()), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = ["q", "tag", "kind", "visibility", "collection"].some((k) => params.get(k));

  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-line py-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search titles, notes, tools, tags…"
        aria-label="Search"
        className="field min-w-56 flex-1 border-transparent bg-transparent px-1 focus:border-transparent"
      />
      <Select label="Type" value={params.get("kind") ?? ""} onChange={(v) => set("kind", v)} options={ENTRY_KINDS} />
      {tags.length > 0 && (
        <Select
          label="Tag"
          value={params.get("tag") ?? ""}
          onChange={(v) => set("tag", v)}
          options={tags.map((t) => ({ value: t, label: `#${t}` }))}
        />
      )}
      {collections && collections.length > 0 && (
        <Select
          label="Collection"
          value={params.get("collection") ?? ""}
          onChange={(v) => set("collection", v)}
          options={collections}
        />
      )}
      {showVisibility && (
        <Select
          label="Visibility"
          value={params.get("visibility") ?? ""}
          onChange={(v) => set("visibility", v)}
          options={[
            { value: "public", label: "Public" },
            { value: "private", label: "Private" },
          ]}
        />
      )}
      {active && (
        <button
          type="button"
          className="eyebrow link-quiet px-2"
          onClick={() => {
            setQ("");
            startTransition(() => router.replace(pathname, { scroll: false }));
          }}
        >
          Clear
        </button>
      )}
      <span className={`eyebrow w-14 text-right transition-opacity ${pending ? "opacity-100" : "opacity-0"}`}>…</span>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly Option[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`field w-auto cursor-pointer py-1.5 text-sm ${value ? "border-ink" : ""}`}
    >
      <option value="">{label}: all</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
