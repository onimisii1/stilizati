"use client";

import { useFormAction } from "./useFormAction";
import type { FormState } from "@/app/actions/auth";
import type { Collection } from "@/lib/types";
import { Field } from "./Field";
import { VisibilityToggle } from "./Toggle";

export function CollectionForm({
  action,
  collection,
  submitLabel,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  collection?: Pick<Collection, "title" | "description" | "is_public">;
  submitLabel: string;
}) {
  const [state, onSubmit, pending] = useFormAction(action, undefined);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Name">
        <input name="title" required maxLength={120} defaultValue={collection?.title ?? ""} placeholder="Typography" className="field" />
      </Field>
      <Field label="Description">
        <textarea name="description" rows={3} defaultValue={collection?.description ?? ""} className="field" />
      </Field>
      <VisibilityToggle
        defaultChecked={collection?.is_public ?? false}
        hint="A public collection shows only its public entries."
      />
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      {state?.message && <p className="text-sm text-muted">{state.message}</p>}
      <button className="btn" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
