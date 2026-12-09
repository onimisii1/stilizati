"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createEntry, processEntryImage, updateEntry } from "@/app/actions/entries";
import { createClient } from "@/lib/supabase/client";
import { BUCKET_NAME, MAX_UPLOAD_BYTES } from "@/lib/upload";
import { ENTRY_KINDS, type Collection, type Entry, type EntryKind } from "@/lib/types";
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

export function EntryForm({ collections, entry, entryCollectionIds = [], initialKind = "image", initialCollectionId, imageUrl }: Props) {
  const router = useRouter();
  const editing = !!entry;
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? initialKind);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function pickFile(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("That isn't an image file.");
    if (f.size > MAX_UPLOAD_BYTES) return setError("Images can be up to 30 MB.");
    setFile(f);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    if (editing) {
      setBusy(true);
      const res = await updateEntry(entry.id, formData);
      setBusy(false);
      if (!res.ok) return setError(res.error);
      router.push(`/vault/entries/${entry.id}`);
      router.refresh();
      return;
    }

    let blob: Blob | null = null;
    if (kind === "image") {
      if (!file) return setError("Choose an image to upload.");
      blob = file;
    } else if (kind === "sketch") {
      const canvas = canvasRef.current;
      blob = canvas ? await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png")) : null;
      if (!blob) return setError("The sketch could not be read.");
    }
    if (blob) formData.set("mime", blob.type);
    formData.set("kind", kind);

    setBusy(true);
    try {
      setStatus("Saving…");
      const res = await createEntry(formData);
      if (!res.ok) throw new Error(res.error);

      if (blob && res.uploadPath) {
        setStatus("Uploading…");
        const supabase = createClient();
        const { error: upErr } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(res.uploadPath, blob, { contentType: blob.type, upsert: true, cacheControl: "31536000" });
        if (upErr) throw new Error(`Upload failed: ${upErr.message}`);
        setStatus("Making thumbnails…");
        const processed = await processEntryImage(res.id);
        if (!processed.ok) throw new Error(processed.error);
      }
      router.push(`/vault/entries/${res.id}`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      setStatus(null);
    }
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
              pickFile(e.dataTransfer.files[0]);
            }}
            className="flex min-h-80 cursor-pointer flex-col items-center justify-center border border-dashed border-line-strong bg-surface p-4 text-center"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="max-h-[60vh] w-auto" />
            ) : (
              <>
                <span className="font-serif text-2xl">Drop an image</span>
                <span className="mt-1 text-sm text-muted">or click to choose · JPEG, PNG, WebP, GIF, AVIF, TIFF · up to 30 MB</span>
              </>
            )}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
        )}

        {kind === "sketch" && !editing && <SketchPad canvasRef={canvasRef} />}

        {editing && imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={entry.title ?? ""} className="mx-auto block max-h-[70vh] w-auto max-w-full border border-line bg-surface" />
        )}

        {kind === "link" && (
          <Field label="Link">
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
        <Field label="Title">
          <input name="title" defaultValue={entry?.title ?? ""} className="field" />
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
            hint="Public entries appear on your profile when your profile is public. Drafts stay private."
          />
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy} className="btn">
            {busy ? (status ?? "Saving…") : editing ? "Save changes" : "Add to vault"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => router.back()} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
