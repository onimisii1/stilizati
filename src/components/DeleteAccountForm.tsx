"use client";

import { useState } from "react";
import { deleteAccount } from "@/app/actions/profile";
import { useFormAction } from "./useFormAction";

export function DeleteAccountForm({ username }: { username: string }) {
  const [state, onSubmit, pending] = useFormAction(deleteAccount, undefined);
  const [typed, setTyped] = useState("");
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="text-sm">
        This permanently deletes your profile, every entry and collection, and all uploaded files. It can&apos;t be
        undone.
      </p>
      <label className="block text-sm text-muted">
        Type <span className="font-mono text-ink">{username}</span> to confirm
        <input
          name="confirm_username"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          className="field mt-1.5"
        />
      </label>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button className="btn btn-danger" disabled={pending || typed.trim().toLowerCase() !== username}>
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
