"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Cloud, Loader2 } from "lucide-react";
import { ApiError } from "@/utils/apiError";
import { useRegister } from "../hooks/use-auth";

export function AuthForm() {
  const router = useRouter();
  const register = useRegister();
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    try {
      await register.mutateAsync({ name: String(form.get("name")), email, password });
      router.replace("/dashboard");
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="brand"><span className="brand-mark"><Cloud /></span> DriveStore</div>
        <div>
          <p className="eyebrow">YOUR CLOUD, SIMPLIFIED</p>
          <h1>Keep your files close.<br />Your storage closer.</h1>
          <p>Connect Google Drive to a secure workspace built for simple, dependable file storage.</p>
        </div>
        <p className="fine-print">Private by design · Your credentials stay encrypted</p>
      </section>
      <section className="auth-panel">
        <form className="auth-card" onSubmit={submit}>
          <div className="mobile-brand"><span className="brand-mark"><Cloud /></span> DriveStore</div>
          <h2>Create your DriveStore account</h2>
          <label>Name<input name="name" autoComplete="name" minLength={2} required placeholder="Your name" /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" minLength={12} required placeholder="••••••••••••" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-action" disabled={register.isPending}>{register.isPending && <Loader2 className="spin" />} Create account</button>
        </form>
      </section>
    </main>
  );
}
