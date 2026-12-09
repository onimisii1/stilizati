"use client";

import { useFormAction } from "./useFormAction";
import { updateProfile } from "@/app/actions/profile";
import type { Profile } from "@/lib/types";
import { Field } from "./Field";
import { VisibilityToggle } from "./Toggle";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, onSubmit, pending] = useFormAction(updateProfile, undefined);
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Field label="Username" hint={`Profile address: /${profile.username}`}>
        <input
          name="username"
          required
          pattern="[a-z0-9_]{3,30}"
          defaultValue={profile.username}
          className="field"
          onChange={(e) => (e.currentTarget.value = e.currentTarget.value.toLowerCase())}
        />
      </Field>
      <Field label="Display name">
        <input name="display_name" maxLength={80} defaultValue={profile.display_name ?? ""} className="field" />
      </Field>
      <Field label="Bio">
        <textarea name="bio" rows={4} maxLength={600} defaultValue={profile.bio ?? ""} className="field" />
      </Field>
      <Field label="Website">
        <input name="website" maxLength={300} defaultValue={profile.website ?? ""} placeholder="https://" className="field" />
      </Field>
      <div className="border-t border-line pt-5">
        <VisibilityToggle
          defaultChecked={profile.is_public}
          label="Public profile"
          hint="When on, anyone can see your public entries and collections at /username. Off hides everything."
        />
      </div>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      {state?.message && <p className="text-sm text-muted">{state.message}</p>}
      <button className="btn" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
