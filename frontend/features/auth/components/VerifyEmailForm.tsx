"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { authApi } from "../api/auth.api";
import { AUTH_KEY } from "../hooks/use-auth";
import { ResendVerificationForm } from "./ResendVerificationForm";

export function VerifyEmailForm() {
  const token = useSearchParams().get("token");
  const router = useRouter();
  const queryClient = useQueryClient();
  const verify = useMutation({
    mutationFn: authApi.verifyEmail,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: AUTH_KEY });
      router.replace("/dashboard");
    },
  });

  return (
    <section className="auth-card">
      <h2>Verify your DriveStore email</h2>
      {token && (
        <button className="primary-action" disabled={verify.isPending} onClick={() => verify.mutate(token)}>
          Verify email
        </button>
      )}
      {!token && <p>This link is missing a verification token.</p>}
      {verify.isError && <p className="form-error" role="alert">{verify.error.message}</p>}
      <details className="mt-6" open={!token || verify.isError || undefined}>
        <summary className="cursor-pointer">Request a new verification link</summary>
        <ResendVerificationForm />
      </details>
    </section>
  );
}
