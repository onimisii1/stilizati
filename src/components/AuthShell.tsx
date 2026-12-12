import { Wordmark } from "./Wordmark";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="hazard h-2" />
      <main className="mx-auto flex min-h-[calc(100vh-0.5rem)] max-w-6xl flex-col px-6 py-8">
        <header>
          <Wordmark />
        </header>
        <div className="flex flex-1 flex-col items-center justify-center py-16">{children}</div>
      </main>
    </>
  );
}
