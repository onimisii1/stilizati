import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { Wordmark } from "@/components/Wordmark";

// The landing page's level directory, like the board by a car-park lift.
const LEVELS = [
  { code: "P1", name: "Vault", text: "Everything you make: images, sketches, notes and links. Private by default." },
  { code: "P2", name: "Collections", text: "Park related work together in zones. Tag it, search it, filter it." },
  { code: "P3", name: "Profile", text: "Flip any piece to public and it shows here, at your own address." },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const { account } = await searchParams;
  const { user } = await getUser();
  if (user) redirect("/vault");

  return (
    <>
      <div aria-hidden className="headroom" />
      <main className="mx-auto flex min-h-[calc(100vh-1.5rem)] max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between">
          <Wordmark />
          <nav className="flex items-center gap-5">
            <Link href="/login" className="eyebrow link-quiet font-bold">
              Sign in
            </Link>
            <Link href="/signup" className="btn">
              Start a vault
            </Link>
          </nav>
        </header>

        {account === "deleted" && (
          <p className="mt-8 border-2 border-line-strong bg-surface px-4 py-3">
            Your account and everything in it has been deleted.
          </p>
        )}
        <section data-level="P0" className="level-head flex flex-1 flex-col justify-center py-20">
          <p className="eyebrow mb-6">Level P0 · Entrance · An archive for makers</p>
          <h1 className="max-w-5xl font-display text-7xl md:text-9xl">
            Keep everything you make. <span className="text-accent">Show only what you choose.</span>
          </h1>
          <p className="mt-8 max-w-xl leading-relaxed text-muted">
            A private vault for images, sketches, notes and links: sorted into collections, tagged, searchable. Flip any piece to
            public and it appears on your profile. Everything else stays yours.
          </p>
          <div className="mt-10 flex gap-3">
            <Link href="/signup" className="btn">
              Create your vault →
            </Link>
            <Link href="/login" className="btn btn-ghost">
              Sign in
            </Link>
          </div>

          <ol className="mt-20 grid gap-4 md:grid-cols-3">
            {LEVELS.map((l) => (
              <li key={l.code} className="border-2 border-line-strong bg-surface">
                <p className="flex items-stretch border-b-2 border-line-strong">
                  <b className="flex items-center bg-accent px-3 font-display text-3xl text-on-accent">{l.code}</b>
                  <span className="px-3 pt-2.5 pb-1.5 font-display text-3xl">{l.name}</span>
                </p>
                <p className="p-4 text-xs leading-relaxed text-muted">{l.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <footer className="eyebrow flex justify-between border-t-2 border-concrete pt-4">
          <span>Stilizati</span>
          <span>Private by default</span>
        </footer>
      </main>
    </>
  );
}
