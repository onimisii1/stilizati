"use client";

import { useOptimistic, useTransition } from "react";
import { setEntryVisibility } from "@/app/actions/entries";

/** Public/private control on an entry page: flips at once, the save follows. */
export function VisibilitySwitch({ entryId, isPublic, profilePublic }: { entryId: string; isPublic: boolean; profilePublic: boolean }) {
  const [shown, setShown] = useOptimistic(isPublic);
  const [, startTransition] = useTransition();

  function flip() {
    const next = !shown;
    startTransition(async () => {
      setShown(next);
      await setEntryVisibility(entryId, next);
    });
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="text-sm">
        <p>{shown ? "Public" : "Private"}</p>
        <p className="text-xs text-muted">
          {shown ? (profilePublic ? "Shown on your profile." : "Will show once your profile is public.") : "Only you can see this."}
        </p>
      </div>
      <button type="button" onClick={flip} className="btn btn-ghost">
        {shown ? "Make private" : "Make public"}
      </button>
    </div>
  );
}
