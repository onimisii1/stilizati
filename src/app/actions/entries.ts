"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { BUCKET, isUuid, parseTags } from "@/lib/entries";
import { ALLOWED_IMAGE_TYPES, makeDerivatives } from "@/lib/images";
import { fetchLinkPreview, fetchPreviewImage } from "@/lib/linkPreview";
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
    if (!ext) return { ok: false, error: "Use a JPEG, PNG, WebP, GIF, AVIF, TIFF or HEIC image." };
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
  // Fetching someone else's page can be slow, so it happens after the response.
  const url = f.url;
  if (kind === "link" && url) after(() => attachLinkPreview(supabase, user.id, id, url, { title: !f.title, body: !f.body }));
  revalidatePath("/vault");
  return { ok: true, id, uploadPath };
}

/**
 * Fill a link entry's title and note from the page (only where the user left
 * them empty) and store its preview image as the entry's thumbnail. Best
 * effort: a page that can't be fetched just leaves the entry as typed.
 */
async function attachLinkPreview(
  supabase: Client,
  userId: string,
  id: string,
  url: string,
  fill: { title: boolean; body: boolean },
) {
  const preview = await fetchLinkPreview(url);
  const patch: { title?: string; body?: string } = {};
  if (fill.title && preview.title) patch.title = preview.title;
  if (fill.body && preview.description) patch.body = preview.description;
  if (patch.title || patch.body) await supabase.from("entries").update(patch).eq("id", id);
  if (!preview.image) return;
  const image = await fetchPreviewImage(preview.image);
  if (!image) return;
  const { data: entry } = await supabase.from("entries").select("id, image_path, thumb_path, display_path").eq("id", id).single();
  if (!entry) return;
  const res = await storeDerivatives(supabase, userId, entry, image, null);
  if (!res.ok) await supabase.from("entries").update({ image_status: "none" }).eq("id", id);
}

type Client = Awaited<ReturnType<typeof getUser>>["supabase"];

/**
 * Turn image bytes into thumb + display WebPs and point the entry at them.
 * File names carry a version, so a replaced image never shows up stale from a
 * cache; files the entry used before are removed once the new ones are saved.
 */
async function storeDerivatives(
  supabase: Client,
  userId: string,
  entry: { id: string; image_path: string | null; thumb_path: string | null; display_path: string | null },
  input: Buffer,
  newOriginal: string | null,
): Promise<EntryResult> {
  const id = entry.id;
  const fail = async (message: string): Promise<EntryResult> => {
    await supabase.from("entries").update({ image_status: "failed" }).eq("id", id);
    return { ok: false, error: message };
  };

  let d;
  try {
    d = await makeDerivatives(input);
  } catch {
    return fail("That file could not be read as an image.");
  }

  const dir = `${userId}/${id}`;
  const v = Date.now().toString(36);
  const thumbPath = `${dir}/thumb-${v}.webp`;
  const displayPath = `${dir}/display-${v}.webp`;
  const upload = (path: string, body: Buffer) =>
    supabase.storage.from(BUCKET).upload(path, body, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
  const [t, disp] = await Promise.all([upload(thumbPath, d.thumb), upload(displayPath, d.display)]);
  if (t.error || disp.error) return fail("Thumbnails could not be saved.");

  const imagePath = newOriginal ?? entry.image_path;
  const { error } = await supabase
    .from("entries")
    .update({
      image_path: imagePath,
      thumb_path: thumbPath,
      display_path: displayPath,
      width: d.width,
      height: d.height,
      blur_data: d.blur.length <= 2000 ? d.blur : null,
      image_status: "ready",
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  const stale = [entry.thumb_path, entry.display_path, newOriginal ? entry.image_path : null].filter(
    (p): p is string => !!p && p !== imagePath && p !== thumbPath && p !== displayPath,
  );
  if (stale.length) await supabase.storage.from(BUCKET).remove(stale);
  try {
    revalidatePath("/vault", "layout");
  } catch {
    // Called from after() (link previews), where there's no render left to revalidate.
  }
  return { ok: true, id };
}

/**
 * Make the WebP copies of an entry's uploaded original. Pass `newOriginal`
 * when the image is being replaced: the entry only switches to it once
 * processing succeeds, so a bad file never breaks an existing entry.
 */
export async function processEntryImage(id: string, newOriginal?: string): Promise<EntryResult> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };
  if (newOriginal && !newOriginal.startsWith(`${user.id}/${id}/original`)) return { ok: false, error: "Bad upload path." };

  const { data: entry } = await supabase
    .from("entries")
    .select("id, image_path, thumb_path, display_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();
  const source = newOriginal ?? entry?.image_path;
  if (!entry || !source) return { ok: false, error: "No image to process." };

  const { data: blob, error: dlError } = await supabase.storage.from(BUCKET).download(source);
  if (dlError || !blob) return { ok: false, error: "The upload could not be read back from storage." };

  const res = await storeDerivatives(supabase, user.id, entry, Buffer.from(await blob.arrayBuffer()), newOriginal ?? null);
  // A replacement that failed leaves the old image in place; drop the unusable upload.
  if (!res.ok && newOriginal) await supabase.storage.from(BUCKET).remove([newOriginal]);
  if (!res.ok && newOriginal && entry.thumb_path) {
    await supabase.from("entries").update({ image_status: "ready" }).eq("id", id);
  }
  return res;
}

/** Where the browser should upload a replacement image for an image or sketch entry. */
export async function prepareImageReplace(id: string, mime: string): Promise<EntryResult> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };
  const ext = ALLOWED_IMAGE_TYPES[mime];
  if (!ext) return { ok: false, error: "Use a JPEG, PNG, WebP, GIF, AVIF, TIFF or HEIC image." };
  const { data: entry } = await supabase.from("entries").select("kind").eq("id", id).eq("user_id", user.id).single();
  if (!entry || (entry.kind !== "image" && entry.kind !== "sketch")) return { ok: false, error: "This entry has no image." };
  return { ok: true, id, uploadPath: `${user.id}/${id}/original-${Date.now().toString(36)}.${ext}` };
}

export async function updateEntry(id: string, formData: FormData): Promise<EntryResult> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };

  const { data: existing } = await supabase
    .from("entries")
    .select("kind, url, thumb_path, display_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();
  if (!existing) return { ok: false, error: "Entry not found." };

  const f = fields(formData);
  if (existing.kind === "link" && !f.url) return { ok: false, error: "Enter a valid http(s) link." };
  const linkChanged = existing.kind === "link" && f.url !== existing.url;

  // A new link drops the old page's preview image.
  const patch = linkChanged
    ? { ...f, thumb_path: null, display_path: null, width: null, height: null, blur_data: null, image_status: "none" as const }
    : f;
  const { error } = await supabase.from("entries").update(patch).eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  try {
    await syncCollections(supabase, id, formData.getAll("collections").map(String));
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (linkChanged && f.url) {
    const old = [existing.thumb_path, existing.display_path].filter((p): p is string => !!p);
    if (old.length) await supabase.storage.from(BUCKET).remove(old);
    const url = f.url;
    after(() => attachLinkPreview(supabase, user.id, id, url, { title: !f.title, body: !f.body }));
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

/** Move one entry to the trash (undoable for 10 minutes; see purgeTrash). */
export async function deleteEntry(id: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };
  const { data, error } = await supabase.rpc("trash_entries", { ids: [id] });
  if (error || !data) return { ok: false, error: error?.message ?? "Entry not found." };
  revalidatePath("/vault", "layout");
  return { ok: true };
}

/** Save one field from the entry page's in-place editors (title or tags). */
export async function updateEntryField(
  id: string,
  field: { title: string } | { tags: string },
): Promise<{ ok: boolean; error?: string; value?: string | string[] | null }> {
  const { supabase, user } = await getUser();
  if (!user) return { ok: false, error: "You are signed out." };
  if (!isUuid(id)) return { ok: false, error: "Bad entry id." };
  const patch =
    "title" in field
      ? { title: String(field.title).trim().slice(0, 200) || null }
      : { tags: parseTags(String(field.tags)) };
  const { data, error } = await supabase
    .from("entries")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("title, tags")
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? "Entry not found." };
  revalidatePath("/vault", "layout");
  return { ok: true, value: "title" in field ? data.title : data.tags };
}
