import Link from "next/link";

export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="font-serif text-2xl tracking-tight">
      Stilizati<span className="text-faint">.</span>
    </Link>
  );
}
