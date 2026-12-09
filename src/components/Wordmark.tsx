import Link from "next/link";

export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="font-blackletter text-[1.7rem] leading-none">
      Stilizati<span className="text-accent">.</span>
    </Link>
  );
}
