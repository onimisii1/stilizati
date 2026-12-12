import Link from "next/link";
import { DeleteAccountForm } from "@/components/DeleteAccountForm";
import { ProfileForm } from "@/components/ProfileForm";
import { getUser } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user } = await getUser();
  const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).single();
  const profile = data as Profile;

  return (
    <main data-level="P4" className="level-head max-w-xl pt-6">
      <p className="eyebrow">Level P4 · Settings</p>
      <h1 className="mb-8 font-display text-6xl">Profile</h1>
      <ProfileForm profile={profile} />

      <section className="mt-16 border-t border-line pt-6">
        <p className="eyebrow mb-3">Account</p>
        <p className="text-sm text-muted">Signed in as {user!.email}.</p>
        <p className="mt-1 text-sm text-muted">
          To change your password, sign out and use{" "}
          <Link href="/forgot-password" className="text-ink underline underline-offset-4">
            Forgot password
          </Link>
          .
        </p>
      </section>

      <section className="mt-12 border-t border-line pt-6">
        <p className="eyebrow mb-3 text-danger">Delete account</p>
        <DeleteAccountForm username={profile.username} />
      </section>
    </main>
  );
}
