"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { BUCKET, isUuid, parseTags } from "@/lib/entries";
import { ALLOWED_IMAGE_TYPES, makeDerivatives } from "@/lib/images";
import type { EntryKind } from "@/lib/types";

export type EntryResult = { ok: true; id: string; uploadPath?: string } | { ok: false; error: string };

const KINDS: EntryKind[] = ["image", "text", "link", "sketch"];

function text(formData: FormData, key: string, max: number) {
  const v = String(formData.get(key) ?? "").trim();
  return v ? v.slice(0, max) : null;
}

function normaliseUrl(raw: string | null) {
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Metadata shared by create and update. */
function fields(formData: FormData) {
  const madeOn = text(formData, "made_on", 10);
  return {
    title: text(formData, "title", 200),
    body: text(formData, "body", 20000),
    url: normaliseUrl(text(formData, "url", 2000)),
    made_on: madeOn && /^\d{4}-\d{2}-\d{2}$/.test(madeOn) ? madeOn : null,
    medium: text(formData, "medium", 200),
    process_notes: text(formData, "process_notes", 20000),
    tags: parseTags(String(formData.get("tags") ?? "")),
    is_public: formData.get("is_public") === "on",
  };
}

async function syncCollections(
  supabase: Awaited<ReturnType<typeof getUser>>["supabase"],
  entryId: string,
  wanted: string[],
) {
  const ids = [...new Set(wanted.filter(isUuid))];
  const { data: current } = await supabase.from("collection_entries").select("collection_id").eq("entry_id", entryId);
  const have = new Set((current ?? []).map((r) => r.collection_id as string));
  const toAdd = ids.filter((id) => !have.has(id));
  const toRemove = [...have].filter((id) => !ids.includes(id));
  // RLS only lets these through for collections and entries the user owns.
  if (toAdd.length) {
    const { error } = await supabase
      .from("collection_entries")
      .insert(toAdd.map((collection_id) => ({ collection_id, entry_id: entryId })));
    if (error) throw new Error(error.message);
  }
  if (toRemove.length) {
    await supabase.from("collection_entries").delete().eq("entry_id", entryId).in("collection_id", toRemove);
  }
}

/**
 * Create an entry. For images and sketches this returns the storage path the
 * browser should upload the original to, straight to Supabase Storage (so big
 * files never pass through this server); the browser then calls
 * processEntryImage to make the thumbnails.
 */
export async function createEntry(formData: FormData): Promise<EntryResult> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out. Sign in again." };

  const kind = String(formData.get("kind")) as EntryKind;
  if (!KINDS.includes(kind)) return { ok: false, error: "Unknown entry type." };
  const f = fields(formData);

  if (kind === "link" && !f.url) return { ok: false, error: "Enter a valid http(s) link." };
  if (kind === "text" && !f.body && !f.title) return { ok: false, error: "Write something first." };

  let ext: string | undefined;
  if (kind === "image" || kind === "sketch") {
    ext = ALLOWED_IMAGE_TYPES[String(formData.get("mime"))];
    if (!ext) return { ok: false, error: "Use a JPEG, PNG, WebP, GIF, AVIF or TIFF image." };
  }

  const id = crypto.randomUUID();
  const uploadPath = ext ? `${user.id}/${id}/original.${ext}` : undefined;
  const { error } = await supabase.from("entries").insert({
    id,
    user_id: user.id,
    kind,
    ...f,
    image_path: uploadPath ?? null,
    image_status: uploadPath ? "pending" : "none",
  });
  if (error) return { ok: false, error: error.message };

  try {
    await syncCollections(supabase, id, formData.getAll("collections").map(String));
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  revalidatePath("/vault");
  return { ok: true, id, uploadPath };
}

/** Make the WebP thumbnail and display copies of an entry's uploaded original. */
export async function processEntryImage(id: string): Promise<EntryResult> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };

  const { data: entry } = await supabase
    .from("entries")
    .select("id, user_id, image_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();
  if (!entry?.image_path) return { ok: false, error: "No image to process." };

  const fail = async (message: string): Promise<EntryResult> => {
    await supabase.from("entries").update({ image_status: "failed" }).eq("id", id);
    return { ok: false, error: message };
  };

  const { data: blob, error: dlError } = await supabase.storage.from(BUCKET).download(entry.image_path);
  if (dlError || !blob) return fail("The upload could not be read back from storage.");

  let d;
  try {
    d = await makeDerivatives(Buffer.from(await blob.arrayBuffer()));
  } catch {
    return fail("That file could not be read as an image.");
  }

  const dir = `${user.id}/${id}`;
  const upload = (name: string, body: Buffer) =>
    supabase.storage.from(BUCKET).upload(`${dir}/${name}`, body, {
      contentType: "image/webp",
      upsert: true,
      cacheControl: "31536000",
    });
  const [t, disp] = await Promise.all([upload("thumb.webp", d.thumb), upload("display.webp", d.display)]);
  if (t.error || disp.error) return fail("Thumbnails could not be saved.");

  const { error } = await supabase
    .from("entries")
    .update({
      thumb_path: `${dir}/thumb.webp`,
      display_path: `${dir}/display.webp`,
      width: d.width,
      height: d.height,
      image_status: "ready",
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/vault");
  return { ok: true, id };
}

export async function updateEntry(id: string, formData: FormData): Promise<EntryResult> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };

  const { data: existing } = await supabase.from("entries").select("kind").eq("id", id).eq("user_id", user.id).single();
  if (!existing) return { ok: false, error: "Entry not found." };

  const f = fields(formData);
  if (existing.kind === "link" && !f.url) return { ok: false, error: "Enter a valid http(s) link." };

  const { error } = await supabase.from("entries").update(f).eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  try {
    await syncCollections(supabase, id, formData.getAll("collections").map(String));
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  revalidatePath("/vault", "layout");
  return { ok: true, id };
}

export async function setEntryVisibility(id: string, isPublic: boolean) {
  const { supabase, user } = await getUser();
  if (!user || !isUuid(id)) return;
  await supabase.from("entries").update({ is_public: isPublic }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/vault", "layout");
}

export async function deleteEntry(id: string) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  if (!isUuid(id)) return;

  const dir = `${user.id}/${id}`;
  const { data: files } = await supabase.storage.from(BUCKET).list(dir);
  if (files?.length) await supabase.storage.from(BUCKET).remove(files.map((f) => `${dir}/${f.name}`));
  await supabase.from("entries").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/vault", "layout");
  redirect("/vault");
}
