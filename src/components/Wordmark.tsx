import Link from "next/link";

/** The name as a car-park entrance sign: black stencil on safety yellow. */
export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 bg-accent px-2.5 pt-1 pb-0.5 font-display text-[1.6rem] leading-none font-black tracking-wide text-on-accent"
    >
      <span aria-hidden className="border-2 border-on-accent px-1 text-[1rem] leading-tight">
        P
      </span>
      Stilizati
    </Link>
  );
}
