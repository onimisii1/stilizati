// Client-side helpers for adding entries; shared by the entry form and paste-to-add.
import { createEntry, deleteEntry, processEntryImage } from "@/app/actions/entries";
import { toUploadable } from "@/lib/clientImages";
import { createClient } from "@/lib/supabase/client";
import { BUCKET_NAME } from "@/lib/upload";

/** Upload an original straight to Storage, then have the server make the WebP copies. */
export async function uploadAndProcess(entryId: string, path: string, blob: Blob, replacing: boolean) {
  const supabase = createClient();
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(path, blob, { contentType: blob.type, upsert: true, cacheControl: "31536000" });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  const processed = await processEntryImage(entryId, replacing ? path : undefined);
  if (!processed.ok) throw new Error(processed.error);
}

/**
 * Create an image or sketch entry from a file (HEIC converted first) with the
 * given fields (title, tags, collections, is_public…). Returns the new id.
 */
export async function addImageEntry(file: Blob, fields: FormData, kind: "image" | "sketch" = "image"): Promise<string> {
  const blob = file instanceof File ? await toUploadable(file) : file;
  const fd = new FormData();
  fields.forEach((v, k) => fd.append(k, v));
  fd.set("kind", kind);
  fd.set("mime", blob.type);
  const res = await createEntry(fd);
  if (!res.ok || !res.uploadPath) throw new Error(res.ok ? "Couldn't prepare the upload." : res.error);
  try {
    await uploadAndProcess(res.id, res.uploadPath, blob, false);
  } catch (err) {
    // Don't leave a half-made entry stuck on "Processing…": bin it (best effort; the trash purge finishes the job).
    await deleteEntry(res.id).catch(() => {});
    throw err;
  }
  return res.id;
}

/** Create a note or link entry. Returns the new id. */
export async function addTextEntry(kind: "text" | "link", fields: FormData): Promise<string> {
  const fd = new FormData();
  fields.forEach((v, k) => fd.append(k, v));
  fd.set("kind", kind);
  const res = await createEntry(fd);
  if (!res.ok) throw new Error(res.error);
  return res.id;
}

export function errorText(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
