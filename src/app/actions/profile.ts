"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { BUCKET } from "@/lib/entries";
import type { FormState } from "./auth";

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    return { error: "Usernames are 3–30 characters: lower-case letters, numbers and underscores." };
  }
  const { data: available } = await supabase.rpc("username_available", { candidate: username });
  if (!available) return { error: `“${username}” is taken or reserved.` };

  let website = String(formData.get("website") ?? "").trim().slice(0, 300) || null;
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;

  const { error } = await supabase
    .from("profiles")
    .update({
      username,
      display_name: String(formData.get("display_name") ?? "").trim().slice(0, 80) || null,
      bio: String(formData.get("bio") ?? "").trim().slice(0, 600) || null,
      website,
      is_public: formData.get("is_public") === "on",
    })
    .eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

/**
 * Delete the signed-in user's account: every file in their Storage folder,
 * then the auth user (profile, entries and collections cascade in Postgres).
 * The user must type their username to confirm.
 */
export async function deleteAccount(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).single();
  const typed = String(formData.get("confirm_username") ?? "").trim().toLowerCase();
  if (!profile || typed !== profile.username) return { error: "Type your username exactly to confirm." };

  const bucket = supabase.storage.from(BUCKET);
  const { data: folders, error: listError } = await bucket.list(user.id, { limit: 10000 });
  if (listError) return { error: "Couldn't list your files. Nothing was deleted; try again." };
  for (const folder of folders ?? []) {
    const { data: files } = await bucket.list(`${user.id}/${folder.name}`, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${user.id}/${folder.name}/${f.name}`);
    if (paths.length) {
      const { error } = await bucket.remove(paths);
      if (error) return { error: "Some files couldn't be deleted. Your account is still here; try again." };
    }
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: error.message };
  await supabase.auth.signOut();
  redirect("/?account=deleted");
}
