"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/apiClient";
import { useSessionStore } from "@/stores/session.store";

export function ResetPasswordForm() {
  const token = useSearchParams().get("token");
  const queryClient = useQueryClient();
  const reset = useMutation({
    mutationFn: (newPassword: string) => apiClient<null>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    }),
    onSuccess: () => {
      useSessionStore.getState().setUser(null);
      queryClient.removeQueries();
    },
  });

  return (
    <section className="auth-card">
      <h2>Reset your DriveStore password</h2>
      {reset.isSuccess ? (
        <p role="status">Password reset successfully. Please log in again</p>
      ) : token ? (
        <form onSubmit={(event) => {
          event.preventDefault();
          reset.mutate(String(new FormData(event.currentTarget).get("newPassword")));
        }}>
          <label>New password
            <input name="newPassword" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          {reset.isError && <p className="form-error" role="alert">{reset.error.message}</p>}
          <button className="primary-action" disabled={reset.isPending}>Reset password</button>
        </form>
      ) : <p>This link is missing a password reset token.</p>}
    </section>
  );
}
