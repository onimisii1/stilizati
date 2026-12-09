"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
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
 * Ctrl/Cmd+V anywhere in the vault adds what's on the clipboard: images become
 * image entries, a lone URL becomes a link, anything else a note. Everything
 * arrives private. On a collection page it's filed into that collection.
 */
export function PasteToAdd() {
  const pathname = usePathname();
  const router = useRouter();
  const enabled = pathname === "/vault" || pathname.startsWith("/vault/collections");
  const collectionId = pathname.match(COLLECTION_PAGE)?.[1];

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

    async function onPaste(e: ClipboardEvent) {
      if (typingInField(e.target) || document.querySelector("[role=dialog]")) return;
      const data = e.clipboardData;
      if (!data) return;

      const images = [...data.files].filter((f) => f.type.startsWith("image/") || isHeicFile(f));
      const text = data.getData("text/plain").trim();
      if (!images.length && !text) return;
      e.preventDefault();

      const jobs: Promise<boolean>[] = [];
      if (images.length) {
        for (const file of images.slice(0, 30)) {
          const problem = checkImageFile(file);
          if (problem) {
            toast(problem, { tone: "error" });
            continue;
          }
          // Screenshots arrive as "image.png"; that's not a title worth keeping.
          const title = /^image\.\w+$/i.test(file.name) ? "" : titleFromFilename(file.name);
          const preview = isHeicFile(file) ? undefined : URL.createObjectURL(file);
          jobs.push(add(title || "Pasted image", preview, "image", () => addImageEntry(file, fields(title))));
        }
      } else if (URL_ONLY.test(text)) {
        const fd = fields("");
        fd.set("url", text);
        jobs.push(add(text, undefined, "link", () => addTextEntry("link", fd)));
      } else {
        const fd = fields("");
        fd.set("body", text.slice(0, 20000));
        jobs.push(add(text.slice(0, 80), undefined, "text", () => addTextEntry("text", fd)));
      }

      const results = await Promise.all(jobs);
      // Counts, tag lists and (on collection pages) the grid itself come from the server.
      if (results.some(Boolean)) router.refresh();
    }

    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [enabled, collectionId, router]);

  return null;
}
