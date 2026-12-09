"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { restoreEntries } from "@/app/actions/bulk";
import { deleteEntry } from "@/app/actions/entries";
import { toast } from "./Toaster";

/** Delete without a confirm dialog: back to the vault with an Undo. */
export function DeleteEntryButton({ entryId, label }: { entryId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    setBusy(true);
    const res = await deleteEntry(entryId);
    if (!res.ok) {
      setBusy(false);
      toast(res.error ?? "Couldn't delete.", { tone: "error" });
      return;
    }
    router.push("/vault");
    router.refresh();
    toast(`Deleted “${label.slice(0, 40)}”`, {
      action: {
        label: "Undo",
        onClick: async () => {
          const undo = await restoreEntries([entryId]);
          if (!undo.ok) return toast(undo.error ?? "Couldn't restore.", { tone: "error" });
          router.push(`/vault/entries/${entryId}`);
          router.refresh();
        },
      },
    });
  }

  return (
    <button type="button" onClick={onClick} disabled={busy} className="btn btn-danger">
      {busy ? "Deleting…" : "Delete"}
    </button>
  );
}
