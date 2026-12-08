"use client";

import { useMutation } from "@tanstack/react-query";
import { authApi } from "../api/auth.api";

export function ResendVerificationForm({ initialEmail = "" }: { initialEmail?: string }) {
  const resend = useMutation({ mutationFn: authApi.resendVerification });

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const email = String(new FormData(event.currentTarget).get("email"));
      resend.mutate(email);
    }}>
      <label>Email address
        <input name="email" type="email" autoComplete="email" defaultValue={initialEmail} required />
      </label>
      <button className="primary-action" disabled={resend.isPending}>Send verification link</button>
      {resend.isSuccess && <p role="status">If your account needs verification, check your inbox for a link.</p>}
      {resend.isError && <p className="form-error" role="alert">{resend.error.message}</p>}
    </form>
  );
}
