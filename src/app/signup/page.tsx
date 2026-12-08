import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { env } from "@/lib/env";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Create your vault" };

export default async function SignupPage() {
  const { user } = await getUser();
  if (user) redirect("/vault");
  return (
    <AuthShell>
      <AuthForm mode="signup" googleEnabled={env.googleEnabled} />
    </AuthShell>
  );
}
