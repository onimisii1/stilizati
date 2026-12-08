"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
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
