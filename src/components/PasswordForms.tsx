"use client";

import Link from "next/link";
import { requestPasswordReset, updatePassword } from "@/app/actions/auth";
import { Field } from "./Field";
import { useFormAction } from "./useFormAction";

export function ForgotPasswordForm() {
  const [state, onSubmit, pending] = useFormAction(requestPasswordReset, undefined);
  return (
    <div className="w-full max-w-sm">
      <h1 className="font-serif text-5xl tracking-tight">Forgot your password?</h1>
      <p className="mt-2 text-muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className="field" />
        </Field>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        {state?.message && <p className="text-sm">{state.message}</p>}
        <button className="btn w-full" disabled={pending}>
          {pending ? "Sending…" : "Send reset link"}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Remembered it?{" "}
        <Link href="/login" className="text-ink underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function NewPasswordForm({ email }: { email: string }) {
  const [state, onSubmit, pending] = useFormAction(updatePassword, undefined);
  return (
    <div className="w-full max-w-sm">
      <h1 className="font-serif text-5xl tracking-tight">Choose a new password</h1>
      <p className="mt-2 text-muted">For {email}.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {/* Lets password managers file the new password under the right account. */}
        <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
        <Field label="New password">
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className="field" />
        </Field>
        <Field label="Repeat it">
          <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="field" />
        </Field>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>
          {pending ? "Saving…" : "Save new password"}
        </button>
      </form>
    </div>
  );
}
