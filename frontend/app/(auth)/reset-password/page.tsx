import { Suspense } from "react";
import { ResetPasswordForm } from "@/features/auth/components/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <main className="auth-panel min-h-screen">
      <Suspense fallback={<p>Loading password reset link…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
