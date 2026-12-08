import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 font-serif text-5xl tracking-tight">Nothing to see here.</h1>
      <p className="mt-3 text-muted">This page doesn&apos;t exist, or it&apos;s private.</p>
      <Link href="/" className="btn btn-ghost mt-8">
        Go home
      </Link>
    </main>
  );
}
