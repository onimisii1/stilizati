import { ProfileForm } from "@/components/ProfileForm";
import { getUser } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user } = await getUser();
  const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).single();

  return (
    <main className="max-w-xl pt-6">
      <p className="eyebrow">Settings</p>
      <h1 className="mb-8 font-serif text-5xl tracking-tight">Profile</h1>
      <ProfileForm profile={data as Profile} />
      <p className="mt-12 border-t border-line pt-4 text-sm text-muted">Signed in as {user!.email}</p>
    </main>
  );
}
