import Link from "next/link";
import { GarageNav } from "@/components/GarageNav";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { purgeTrash } from "@/lib/trash";
import { signOut } from "@/app/actions/auth";
import { PasteToAdd } from "@/components/PasteToAdd";
import { Shortcuts } from "@/components/Shortcuts";
import { Toaster } from "@/components/Toaster";
import { Wordmark } from "@/components/Wordmark";
import { getUser } from "@/lib/supabase/server";

export default async function VaultLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("username, is_public").eq("id", user.id).single();
  // Clear out entries deleted more than 10 minutes ago (past their Undo window).
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) after(() => purgeTrash(session.access_token, user.id).catch(() => {}));

  return (
    <>
      <div aria-hidden className="hazard h-2" />
      <div className="mx-auto max-w-[1800px] px-5 pb-24 md:px-8">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b-2 border-concrete py-5">
          <Wordmark href="/vault" />
          <GarageNav
            levels={[
              { code: "P1", label: "Vault", href: "/vault" },
              { code: "P2", label: "Collections", href: "/vault/collections" },
              ...(profile
                ? [
                    {
                      code: "P3",
                      label: "Profile",
                      href: `/${profile.username}`,
                      note: profile.is_public ? undefined : "(private)",
                    },
                  ]
                : []),
              { code: "P4", label: "Settings", href: "/vault/settings" },
            ]}
          />
          <div className="ml-auto flex items-center gap-4">
            <form action={signOut}>
              <button className="eyebrow link-quiet font-bold">Exit ↗</button>
            </form>
            <Link href="/vault/new" className="btn">
              + New<span className="hidden sm:inline">&nbsp;entry</span>
            </Link>
          </div>
        </header>
        {children}
        <PasteToAdd />
        <Shortcuts />
        <Toaster />
      </div>
    </>
  );
}
