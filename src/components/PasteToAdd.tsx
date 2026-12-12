"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getEntryViews } from "@/app/actions/bulk";
import { addImageEntry, addTextEntry, errorText } from "@/lib/addEntry";
import { checkImageFile, isHeicFile, titleFromFilename } from "@/lib/clientImages";
import { emit } from "@/lib/pendingEntries";
import { toast } from "./Toaster";

const COLLECTION_PAGE = /^\/vault\/collections\/([0-9a-f-]{36})$/i;
const URL_ONLY = /^https?:\/\/\S+$/i;

function typingInField(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true']");
}

/**
 * Ctrl/Cmd+V or drag-and-drop anywhere in the vault adds content: images become
 * image entries, a lone URL becomes a link, anything else a note. Everything
 * arrives private. On a collection page it's filed into that collection.
 */
export function PasteToAdd() {
  const pathname = usePathname();
  const router = useRouter();
  const enabled = pathname === "/vault" || pathname.startsWith("/vault/collections");
  const collectionId = pathname.match(COLLECTION_PAGE)?.[1];
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    async function add(label: string, previewUrl: string | undefined, kind: "image" | "text" | "link", work: () => Promise<string>) {
      const tempId = crypto.randomUUID();
      emit("stilizati:pending", { tempId, kind, label, previewUrl });
      try {
        const id = await work();
        const [view] = await getEntryViews([id]);
        emit("stilizati:added", { tempId, view: view ?? null });
        toast(`Added “${label.slice(0, 40)}”`, { href: `/vault/entries/${id}`, linkText: "Open" });
        return true;
      } catch (err) {
        emit("stilizati:failed", { tempId });
        toast(`Couldn't add ${label.slice(0, 40)}: ${errorText(err)}`, { tone: "error" });
        return false;
      } finally {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
      }
    }

    function fields(title: string) {
      const fd = new FormData();
      if (title) fd.set("title", title);
      if (collectionId) fd.append("collections", collectionId);
      return fd;
    }

    /** Turn clipboard or dropped content into entries; at most three uploads at a time. */
    async function addContent(files: File[], text: string, verb: "Pasted" | "Dropped") {
      const jobs: (() => Promise<boolean>)[] = [];
      const images = files.filter((f) => f.type.startsWith("image/") || isHeicFile(f));
      if (images.length) {
        if (images.length > 30) toast("Only the first 30 images were added.", { tone: "error" });
        for (const file of images.slice(0, 30)) {
          const problem = checkImageFile(file);
          if (problem) {
            toast(problem, { tone: "error" });
            continue;
          }
          // Screenshots arrive as "image.png"; that's not a title worth keeping.
          const title = /^image\.\w+$/i.test(file.name) ? "" : titleFromFilename(file.name);
          const preview = isHeicFile(file) ? undefined : URL.createObjectURL(file);
          jobs.push(() => add(title || `${verb} image`, preview, "image", () => addImageEntry(file, fields(title))));
        }
      } else if (files.length) {
        toast("Only images can be dropped or pasted as files.", { tone: "error" });
      } else if (URL_ONLY.test(text)) {
        const fd = fields("");
        fd.set("url", text);
        jobs.push(() => add(text, undefined, "link", () => addTextEntry("link", fd)));
      } else if (text) {
        const fd = fields("");
        fd.set("body", text.slice(0, 20000));
        jobs.push(() => add(text.slice(0, 80), undefined, "text", () => addTextEntry("text", fd)));
      }

      const results: boolean[] = [];
      const workers = Array.from({ length: Math.min(3, jobs.length) }, async () => {
        while (jobs.length) results.push(await jobs.shift()!());
      });
      await Promise.all(workers);
      // Counts, tag lists and (on collection pages) the grid itself come from the server.
      if (results.some(Boolean)) router.refresh();
    }

    function onPaste(e: ClipboardEvent) {
      if (typingInField(e.target) || document.querySelector("[role=dialog]")) return;
      const data = e.clipboardData;
      if (!data) return;
      const files = [...data.files];
      const text = data.getData("text/plain").trim();
      if (!files.length && !text) return;
      e.preventDefault();
      void addContent(files, text, "Pasted");
    }

    // Drag and drop anywhere on the page. The counter copes with dragenter/
    // dragleave firing for every child element the pointer crosses.
    let depth = 0;
    const carries = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].some((t) => t === "Files" || t === "text/uri-list");
    function onDragEnter(e: DragEvent) {
      if (!carries(e)) return;
      e.preventDefault();
      if (++depth === 1) setDragging(true);
    }
    function onDragOver(e: DragEvent) {
      if (!carries(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
    }
    function onDragLeave(e: DragEvent) {
      if (!carries(e)) return;
      if (--depth <= 0) {
        depth = 0;
        setDragging(false);
      }
    }
    function onDrop(e: DragEvent) {
      if (!carries(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const dt = e.dataTransfer!;
      const files = [...dt.files];
      // text/uri-list: one URL per line; lines starting with # are comments.
      const url = dt.getData("text/uri-list").split(/\r?\n/).find((l) => l && !l.startsWith("#"))?.trim() ?? "";
      void addContent(files, files.length ? "" : url || dt.getData("text/plain").trim(), "Dropped");
    }

    document.addEventListener("paste", onPaste);
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [enabled, collectionId, router]);

  if (!dragging) return null;
  return (
    <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center border-2 border-dashed border-ink bg-paper/85">
      <div className="text-center">
        <p className="font-display text-5xl">Drop to add</p>
        <p className="mt-2 text-sm text-muted">
          Images, or a link from another tab · private until you say otherwise{collectionId ? " · goes into this collection" : ""}
        </p>
      </div>
    </div>
  );
}
