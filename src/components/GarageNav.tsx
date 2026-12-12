"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type Level = { code: string; label: string; href: string; note?: string };

/** Navigation as car-park level signs. The current level is lit yellow. */
export function GarageNav({ levels }: { levels: Level[] }) {
  const path = usePathname();
  // The longest matching href wins, so /vault/collections lights P2, not P1.
  const current = levels
    .filter((l) => path === l.href || path.startsWith(`${l.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav
      aria-label="Levels"
      className="order-last -mx-5 flex w-[calc(100%+2.5rem)] items-center gap-2 overflow-x-auto px-5 md:order-none md:mx-0 md:w-auto md:flex-wrap md:overflow-visible md:px-0"
    >
      {levels.map((l) => (
        <Link key={l.href} href={l.href} className="sign shrink-0" aria-current={l === current ? "page" : undefined}>
          <b>{l.code}</b>
          <span>
            {l.label}
            {l.note && <em className="ml-1.5 not-italic opacity-60">{l.note}</em>}
          </span>
        </Link>
      ))}
    </nav>
  );
}
