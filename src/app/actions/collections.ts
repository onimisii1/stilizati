"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/entries";
import type { FormState } from "./auth";

function fields(formData: FormData) {
  return {
    title: String(formData.get("title") ?? "").trim().slice(0, 120),
    description: String(formData.get("description") ?? "").trim().slice(0, 2000) || null,
    is_public: formData.get("is_public") === "on",
  };
}

export async function createCollection(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const f = fields(formData);
  if (!f.title) return { error: "Give the collection a name." };

  const { data, error } = await supabase
    .from("collections")
    .insert({ ...f, user_id: user.id })
    .select("id")
    .single();
  if (error) return { error: error.message };
  revalidatePath("/vault", "layout");
  redirect(`/vault/collections/${data.id}`);
}

export async function updateCollection(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  if (!isUuid(id)) return { error: "Bad collection id." };
  const f = fields(formData);
  if (!f.title) return { error: "Give the collection a name." };

  const { error } = await supabase.from("collections").update(f).eq("id", id).eq("user_id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/vault", "layout");
  return { message: "Saved." };
}

export async function removeFromCollection(collectionId: string, entryId: string) {
  const { supabase, user } = await getUser();
  if (!user || !isUuid(collectionId) || !isUuid(entryId)) return;
  await supabase.from("collection_entries").delete().eq("collection_id", collectionId).eq("entry_id", entryId);
  revalidatePath(`/vault/collections/${collectionId}`);
}

export async function deleteCollection(id: string) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  if (!isUuid(id)) return;
  // Entries stay in the vault; only the board and its memberships go.
  await supabase.from("collections").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/vault", "layout");
  redirect("/vault/collections");
}
