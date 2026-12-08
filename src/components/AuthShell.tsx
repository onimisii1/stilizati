import { Wordmark } from "./Wordmark";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <header>
        <Wordmark />
      </header>
      <div className="flex flex-1 flex-col items-center justify-center py-16">{children}</div>
    </main>
  );
}
