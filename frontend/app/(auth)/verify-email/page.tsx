import { Suspense } from "react";
import { VerifyEmailForm } from "@/features/auth/components/VerifyEmailForm";

export default function VerifyEmailPage() {
  return (
    <main className="auth-panel min-h-screen">
      <Suspense fallback={<p>Loading verification link…</p>}>
        <VerifyEmailForm />
      </Suspense>
    </main>
  );
}
