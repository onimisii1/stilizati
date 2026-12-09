"use client";

import { useFormAction } from "./useFormAction";
import Link from "next/link";
import { signIn, signUp } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { Field } from "./Field";

export function AuthForm({ mode, next, googleEnabled }: { mode: "login" | "signup"; next?: string; googleEnabled: boolean }) {
  const [state, onSubmit, pending] = useFormAction(mode === "login" ? signIn : signUp, undefined);

  async function google() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next ?? "/vault")}` },
    });
  }

  return (
    <div className="w-full max-w-sm">
      <h1 className="font-serif text-5xl tracking-tight">{mode === "login" ? "Welcome back" : "Start a vault"}</h1>
      <p className="mt-2 text-muted">
        {mode === "login" ? "Sign in to your archive." : "Everything you add is private until you say otherwise."}
      </p>

      {googleEnabled && (
        <>
          <button type="button" onClick={google} className="btn btn-ghost mt-8 w-full">
            Continue with Google
          </button>
          <div className="eyebrow my-6 flex items-center gap-3 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
            or
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className={`space-y-4 ${googleEnabled ? "" : "mt-8"}`}>
        <input type="hidden" name="next" value={next ?? ""} />
        {mode === "signup" && (
          <Field label="Username" hint="Your profile lives at /username">
            <input
              name="username"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-z0-9_]{3,30}"
              autoComplete="username"
              className="field"
              onChange={(e) => (e.currentTarget.value = e.currentTarget.value.toLowerCase())}
            />
          </Field>
        )}
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className="field" />
        </Field>
        <Field
          label="Password"
          hint={
            mode === "login" ? (
              <Link href="/forgot-password" className="underline-offset-4 hover:underline">
                Forgot it?
              </Link>
            ) : undefined
          }
        >
          <input
            name="password"
            type="password"
            required
            minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className="field"
          />
        </Field>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        {state?.message && <p className="text-sm">{state.message}</p>}
        <button type="submit" disabled={pending} className="btn w-full">
          {pending ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href="/signup" className="text-ink underline underline-offset-4">
              Create a vault
            </Link>
          </>
        ) : (
          <>
            Have an account?{" "}
            <Link href="/login" className="text-ink underline underline-offset-4">
              Sign in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
