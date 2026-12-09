"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createEntry, prepareImageReplace, processEntryImage, updateEntry } from "@/app/actions/entries";
import { checkImageFile, titleFromFilename, toUploadable } from "@/lib/clientImages";
import { createClient } from "@/lib/supabase/client";
import { ENTRY_KINDS, type Collection, type Entry, type EntryKind } from "@/lib/types";
import { BUCKET_NAME } from "@/lib/upload";
import { Field } from "./Field";
import { SketchPad } from "./SketchPad";
import { VisibilityToggle } from "./Toggle";

type Props = {
  collections: Pick<Collection, "id" | "title" | "is_public">[];
  /** Present when editing. */
  entry?: Entry;
  entryCollectionIds?: string[];
  initialKind?: EntryKind;
  initialCollectionId?: string;
  /** Signed URL of the current image, shown while editing an image or sketch. */
  imageUrl?: string | null;
};

const MAX_FILES = 30;
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif,image/tiff,image/heic,image/heif,.heic,.heif";

/** Upload an original straight to Storage, then have the server make the WebP copies. */
async function uploadAndProcess(entryId: string, path: string, blob: Blob, replacing: boolean) {
  const supabase = createClient();
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(path, blob, { contentType: blob.type, upsert: true, cacheControl: "31536000" });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  const processed = await processEntryImage(entryId, replacing ? path : undefined);
  if (!processed.ok) throw new Error(processed.error);
}

function useObjectUrls(files: File[]) {
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

export function EntryForm({ collections, entry, entryCollectionIds = [], initialKind = "image", initialCollectionId, imageUrl }: Props) {
  const router = useRouter();
  const editing = !!entry;
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? initialKind);
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previews = useObjectUrls(files);
  const hasImage = kind === "image" || kind === "sketch";
  const multi = !editing && kind === "image" && files.length > 1;

  function pickFiles(list: FileList | null | undefined, allowMany: boolean) {
    setError(null);
    const picked = [...(list ?? [])].slice(0, allowMany ? MAX_FILES : 1);
    if (!picked.length) return;
    const problems = picked.map(checkImageFile).filter(Boolean);
    if (problems.length) return setError(problems.join(" "));
    if ((list?.length ?? 0) > MAX_FILES) setError(`Only the first ${MAX_FILES} images were added.`);
    setFiles(picked);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    setBusy(true);
    try {
      if (editing) await saveEdit(formData);
      else await saveNew(formData);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
      setStatus(null);
    }
  }

  async function saveEdit(formData: FormData) {
    setStatus("Saving…");
    const res = await updateEntry(entry!.id, formData);
    if (!res.ok) throw new Error(res.error);
    if (files[0]) {
      setStatus(/\.hei[cf]$/i.test(files[0].name) ? "Converting HEIC…" : "Uploading…");
      const blob = await toUploadable(files[0]);
      const prep = await prepareImageReplace(entry!.id, blob.type);
      if (!prep.ok || !prep.uploadPath) throw new Error(prep.ok ? "Couldn't prepare the upload." : prep.error);
      setStatus("Making thumbnails…");
      await uploadAndProcess(entry!.id, prep.uploadPath, blob, true);
    }
    router.push(`/vault/entries/${entry!.id}`);
    router.refresh();
  }

  async function saveNew(formData: FormData) {
    formData.set("kind", kind);

    if (kind === "text" || kind === "link") {
      setStatus("Saving…");
      const res = await createEntry(formData);
      if (!res.ok) throw new Error(res.error);
      router.push(`/vault/entries/${res.id}`);
      router.refresh();
      return;
    }

    if (kind === "sketch") {
      const canvas = canvasRef.current;
      const blob = canvas ? await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png")) : null;
      if (!blob) throw new Error("The sketch could not be read.");
      formData.set("mime", blob.type);
      setStatus("Saving…");
      const res = await createEntry(formData);
      if (!res.ok || !res.uploadPath) throw new Error(res.ok ? "Couldn't prepare the upload." : res.error);
      setStatus("Uploading…");
      await uploadAndProcess(res.id, res.uploadPath, blob, false);
      router.push(`/vault/entries/${res.id}`);
      router.refresh();
      return;
    }

    // Images: one or many. Each file becomes its own entry with the shared details.
    if (!files.length) throw new Error("Choose an image to upload.");
    const baseTitle = String(formData.get("title") ?? "").trim();
    const failures: string[] = [];
    let lastId: string | null = null;

    for (const [i, file] of files.entries()) {
      const step = files.length > 1 ? ` ${i + 1} of ${files.length}` : "";
      try {
        setStatus(/\.hei[cf]$/i.test(file.name) ? `Converting HEIC${step}…` : `Uploading${step}…`);
        const blob = await toUploadable(file);
        const fd = new FormData();
        formData.forEach((v, k) => fd.append(k, v));
        fd.set("mime", blob.type);
        fd.set("title", files.length > 1 ? (baseTitle ? `${baseTitle} ${i + 1}` : titleFromFilename(file.name)) : baseTitle);
        const res = await createEntry(fd);
        if (!res.ok || !res.uploadPath) throw new Error(res.ok ? "couldn't prepare the upload" : res.error);
        await uploadAndProcess(res.id, res.uploadPath, blob, false);
        lastId = res.id;
      } catch (err) {
        failures.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (files.length === 1 && lastId) {
      router.push(`/vault/entries/${lastId}`);
    } else if (!failures.length) {
      router.push(initialCollectionId ? `/vault/collections/${initialCollectionId}` : "/vault");
    } else {
      // Keep the form open with only the files that didn't make it.
      setFiles(files.filter((f) => failures.some((m) => m.startsWith(`${f.name}:`))));
      setBusy(false);
      setStatus(null);
      setError(`${files.length - failures.length} added. These failed: ${failures.join("; ")}`);
      return;
    }
    router.refresh();
  }

  const selected = new Set(editing ? entryCollectionIds : initialCollectionId ? [initialCollectionId] : []);

  return (
    <form onSubmit={onSubmit} className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        {!editing && (
          <div className="flex gap-1 border-b border-line">
            {ENTRY_KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                onClick={() => setKind(k.value)}
                className={`-mb-px border-b px-3 py-2 text-sm ${kind === k.value ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}

        {kind === "image" && !editing && (
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pickFiles(e.dataTransfer.files, true);
            }}
            className="flex min-h-80 cursor-pointer flex-col items-center justify-center border border-dashed border-line-strong bg-surface p-4 text-center"
          >
            {files.length === 1 ? (
              <FilePreview file={files[0]} url={previews[0]} />
            ) : files.length > 1 ? (
              <div className="w-full">
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {files.map((f, i) => (
                    <FilePreview key={`${f.name}-${i}`} file={f} url={previews[i]} small />
                  ))}
                </div>
                <p className="mt-3 text-sm text-muted">{files.length} images · click to choose again</p>
              </div>
            ) : (
              <>
                <span className="font-serif text-2xl">Drop images</span>
                <span className="mt-1 text-sm text-muted">
                  or click to choose · up to {MAX_FILES} at once · JPEG, PNG, WebP, GIF, AVIF, TIFF, HEIC · 30 MB each
                </span>
              </>
            )}
            <input type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" onChange={(e) => pickFiles(e.target.files, true)} />
          </label>
        )}

        {kind === "sketch" && !editing && <SketchPad canvasRef={canvasRef} />}

        {editing && hasImage && (
          <div className="space-y-3">
            {files[0] ? (
              <FilePreview file={files[0]} url={previews[0]} />
            ) : (
              imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageUrl} alt={entry.title ?? ""} className="mx-auto block max-h-[70vh] w-auto max-w-full border border-line bg-surface" />
              )
            )}
            <div className="flex items-center gap-3 text-sm">
              <label className="btn btn-ghost cursor-pointer">
                {files[0] ? "Choose a different image" : "Replace image"}
                <input type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => pickFiles(e.target.files, false)} />
              </label>
              {files[0] && (
                <button type="button" className="link-quiet" onClick={() => setFiles([])}>
                  Keep the current one
                </button>
              )}
            </div>
            {files[0] && <p className="text-xs text-muted">The new image replaces the old one when you save. Title, tags and collections stay.</p>}
          </div>
        )}

        {kind === "link" && (
          <Field label="Link" hint="Empty title, note and image fill in from the page">
            <input name="url" type="url" required defaultValue={entry?.url ?? ""} placeholder="https://" className="field" />
          </Field>
        )}

        {(kind === "text" || kind === "link") && (
          <Field label={kind === "text" ? "Note" : "Why it matters (optional)"}>
            <textarea
              name="body"
              rows={kind === "text" ? 12 : 4}
              defaultValue={entry?.body ?? ""}
              className="field font-serif text-lg"
              placeholder={kind === "text" ? "Write…" : ""}
            />
          </Field>
        )}
      </div>

      <div className="space-y-5">
        <Field label="Title" hint={multi ? "Empty = use each file's name" : undefined}>
          <input name="title" defaultValue={entry?.title ?? ""} className="field" placeholder={multi ? "e.g. Poster series (numbered)" : ""} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input name="made_on" type="date" defaultValue={entry?.made_on ?? ""} className="field" />
          </Field>
          <Field label="Medium / tools">
            <input name="medium" defaultValue={entry?.medium ?? ""} placeholder="Gouache, Procreate…" className="field" />
          </Field>
        </div>
        <Field label="Process notes">
          <textarea name="process_notes" rows={4} defaultValue={entry?.process_notes ?? ""} className="field" />
        </Field>
        <Field label="Tags" hint="Separate with commas">
          <input name="tags" defaultValue={entry?.tags.join(", ") ?? ""} placeholder="typography, wip" className="field" />
        </Field>

        {collections.length > 0 && (
          <fieldset>
            <legend className="eyebrow mb-2">Collections</legend>
            <div className="flex flex-wrap gap-2">
              {collections.map((c) => (
                <label key={c.id} className="cursor-pointer">
                  <input type="checkbox" name="collections" value={c.id} defaultChecked={selected.has(c.id)} className="peer sr-only" />
                  <span className="inline-block border border-line px-2.5 py-1 text-sm text-muted peer-checked:border-ink peer-checked:text-ink">
                    {c.title}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="border-t border-line pt-5">
          <VisibilityToggle
            defaultChecked={entry?.is_public ?? false}
            hint={
              multi
                ? "Applies to every image in this batch. Public entries appear on your profile when it's public."
                : "Public entries appear on your profile when your profile is public. Drafts stay private."
            }
          />
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy} className="btn">
            {busy ? (status ?? "Saving…") : editing ? "Save changes" : multi ? `Add ${files.length} images` : "Add to vault"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => router.back()} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}

/** Browsers can't display HEIC, so those show as a labelled tile until converted on upload. */
function FilePreview({ file, url, small }: { file: File; url: string; small?: boolean }) {
  if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type)) {
    return (
      <div className={`eyebrow flex items-center justify-center border border-line bg-paper text-center ${small ? "aspect-square p-1 text-[9px]" : "aspect-[4/3] w-full"}`}>
        HEIC · {small ? "" : file.name}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={small ? "aspect-square w-full object-cover" : "mx-auto max-h-[60vh] w-auto"} />
  );
}
