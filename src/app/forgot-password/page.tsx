import { AuthShell } from "@/components/AuthShell";
import { ForgotPasswordForm } from "@/components/PasswordForms";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
