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
  // An entry that leaves the collection can't stay its cover.
  await supabase.from("collections").update({ cover_entry_id: null }).eq("id", collectionId).eq("cover_entry_id", entryId);
  revalidatePath(`/vault/collections/${collectionId}`);
}

/** Pick which entry represents the collection (null = automatic: the first ones in order). */
export async function setCollectionCover(collectionId: string, entryId: string | null) {
  const { supabase, user } = await getUser();
  if (!user || !isUuid(collectionId) || (entryId !== null && !isUuid(entryId))) return;
  // RLS checks the entry is the user's own; the app also requires it to be in this collection.
  if (entryId) {
    const { data } = await supabase
      .from("collection_entries")
      .select("entry_id")
      .eq("collection_id", collectionId)
      .eq("entry_id", entryId)
      .maybeSingle();
    if (!data) return;
  }
  await supabase.from("collections").update({ cover_entry_id: entryId }).eq("id", collectionId).eq("user_id", user.id);
  revalidatePath("/vault", "layout");
}

/** Save a manual order: `entryIds` top to bottom. Entries not listed keep their place after these. */
export async function setCollectionOrder(collectionId: string, entryIds: string[]): Promise<{ error?: string }> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "You are signed out." };
  if (!isUuid(collectionId) || !Array.isArray(entryIds) || entryIds.length > 1000 || !entryIds.every(isUuid)) {
    return { error: "Bad request." };
  }
  const { data: owned } = await supabase.from("collections").select("id").eq("id", collectionId).eq("user_id", user.id).maybeSingle();
  if (!owned) return { error: "Collection not found." };

  // Small batches keep this quick without flooding the API.
  for (let i = 0; i < entryIds.length; i += 25) {
    const batch = entryIds.slice(i, i + 25);
    const results = await Promise.all(
      batch.map((entryId, j) =>
        supabase.from("collection_entries").update({ position: i + j }).eq("collection_id", collectionId).eq("entry_id", entryId),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) return { error: failed.error.message };
  }
  revalidatePath("/vault", "layout");
  return {};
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
