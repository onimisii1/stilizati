import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { Wordmark } from "@/components/Wordmark";

export default async function Home({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const { account } = await searchParams;
  const { user } = await getUser();
  if (user) redirect("/vault");

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <header className="flex items-center justify-between">
        <Wordmark />
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/login" className="link-quiet">
            Sign in
          </Link>
          <Link href="/signup" className="btn">
            Start a vault
          </Link>
        </nav>
      </header>

      {account === "deleted" && (
        <p className="mt-8 border border-line bg-surface px-4 py-3 text-sm">Your account and everything in it has been deleted.</p>
      )}
      <section className="flex flex-1 flex-col justify-center py-24">
        <p className="eyebrow mb-6">An archive for makers</p>
        <h1 className="max-w-4xl font-serif text-6xl leading-[0.95] tracking-tight md:text-8xl">
          Keep everything you make. <em className="text-muted">Show only what you choose.</em>
        </h1>
        <p className="mt-8 max-w-xl text-lg text-muted">
          A private vault for images, sketches, notes and links — sorted into collections, tagged, searchable.
          Flip any piece to public and it appears on your profile. Everything else stays yours.
        </p>
        <div className="mt-10 flex gap-3">
          <Link href="/signup" className="btn">
            Create your vault
          </Link>
          <Link href="/login" className="btn btn-ghost">
            Sign in
          </Link>
        </div>
      </section>

      <footer className="eyebrow flex justify-between border-t border-line pt-4">
        <span>Stilizati</span>
        <span>Private by default</span>
      </footer>
    </main>
  );
}
