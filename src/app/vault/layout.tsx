import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { PasteToAdd } from "@/components/PasteToAdd";
import { Toaster } from "@/components/Toaster";
import { Wordmark } from "@/components/Wordmark";
import { getUser } from "@/lib/supabase/server";

export default async function VaultLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("username, is_public").eq("id", user.id).single();

  return (
    <div className="mx-auto max-w-[1800px] px-5 pb-24 md:px-8">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-3 py-6">
        <Wordmark href="/vault" />
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/vault" className="link-quiet">
            Vault
          </Link>
          <Link href="/vault/collections" className="link-quiet">
            Collections
          </Link>
          {profile && (
            <Link href={`/${profile.username}`} className="link-quiet">
              Profile{!profile.is_public && <span className="text-faint"> (private)</span>}
            </Link>
          )}
          <Link href="/vault/settings" className="link-quiet">
            Settings
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <form action={signOut}>
            <button className="link-quiet text-sm">Sign out</button>
          </form>
          <Link href="/vault/new" className="btn">
            + New entry
          </Link>
        </div>
      </header>
      {children}
      <PasteToAdd />
      <Toaster />
    </div>
  );
}
