import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { NewPasswordForm } from "@/components/PasswordForms";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  const { user } = await getUser();
  // The emailed link signs the user in via /auth/callback before landing here.
  if (!user) redirect(`/login?error=${encodeURIComponent("That reset link is invalid or has expired. Request a new one.")}`);
  return (
    <AuthShell>
      <NewPasswordForm email={user.email ?? ""} />
    </AuthShell>
  );
}
