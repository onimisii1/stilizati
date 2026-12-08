import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { env } from "@/lib/env";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const { user } = await getUser();
  if (user) redirect("/vault");
  return (
    <AuthShell>
      {error && <p className="mb-6 text-sm text-danger">{error}</p>}
      <AuthForm mode="login" next={next} googleEnabled={env.googleEnabled} />
    </AuthShell>
  );
}
