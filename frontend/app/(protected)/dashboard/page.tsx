"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Cloud, Database, HardDrive, Link2, Loader2, LogOut, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useCurrentUser, useLogout } from "@/features/auth/hooks/use-auth";
import { driveApi } from "@/features/drive/drive.api";
import { ApiError } from "@/utils/apiError";
import { useSessionStore } from "@/stores/session.store";

function bytes(value: string | null) {
  if (!value) return "—";
  const amount = Number(value);
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(amount || 1) / Math.log(1024)), units.length - 1);
  return `${(amount / 1024 ** index).toFixed(index > 2 ? 1 : 0)} ${units[index]}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: profile, refetch } = useCurrentUser();
  const user = useSessionStore((state) => state.user);
  const logout = useLogout();
  const accounts = profile?.driveAccounts.filter((account) => account.status !== "DISCONNECT") ?? [];
  const drive = accounts[0];

  useEffect(() => {
    const status = params.get("drive");
    if (status === "connected") {
      toast.add({ type: "success", title: "Google Drive connected", description: params.get("account") ?? "Your account is ready." });
      void refetch();
      router.replace("/dashboard");
    } else if (status === "error") {
      toast.add({ type: "error", title: "Connection failed", description: params.get("message") ?? "Please try again." });
      router.replace("/dashboard");
    }
  }, [params, refetch, router]);

  const connect = useMutation({
    mutationFn: driveApi.connect,
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (cause) => {
      toast.add({ type: "error", title: "Could not start connection", description: cause instanceof ApiError ? cause.message : "Please try again." });
    },
  });

  const disconnect = useMutation({
    mutationFn: driveApi.disconnect,
    onSuccess: async () => {
      await refetch();
      toast.add({ type: "success", title: "Drive disconnected" });
    },
    onError: (cause) => {
      toast.add({ type: "error", title: "Could not disconnect", description: cause instanceof ApiError ? cause.message : "Please try again." });
    },
  });
  const busy = connect.isPending || disconnect.isPending;

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Cloud /></span> DriveStore</div>
        <div className="topbar-actions"><span className="avatar">{user?.name?.[0]?.toUpperCase()}</span><span className="user-label"><b>{user?.name}</b><small>{user?.email}</small></span><button className="icon-button" title="Sign out" onClick={() => logout.mutate(undefined, { onSuccess: () => router.replace("/signup") })}><LogOut /></button></div>
      </header>
      <section className="dashboard-content">
        <div className="welcome"><div><h1>Good to see you, {user?.name?.split(" ")[0]}.</h1><p>Manage your Google Drive accounts and project storage.</p><Link className="secondary-action mt-3" href="/projects">Manage projects and API keys</Link></div><span className="security-pill"><ShieldCheck /> Session protected</span></div>
        <div className="metric-grid">
          <article className="metric"><span><Link2 /></span><div><small>Connection</small><strong>{drive ? "Connected" : "Not connected"}</strong></div></article>
          <article className="metric"><span><Database /></span><div><small>Storage used</small><strong>{bytes(drive?.quotaUsed ?? null)}</strong></div></article>
          <article className="metric"><span><HardDrive /></span><div><small>Total capacity</small><strong>{bytes(drive?.quotaTotal ?? null)}</strong></div></article>
        </div>
        <section className="drive-card">
          <div className="drive-card-heading"><h2>Google Drive accounts</h2></div>
          <div className="grid gap-3">
            {accounts.map((account) => (
              <div className="account-row" key={account.id}>
                <div className="google-mark">G</div>
                <div className="account-copy"><b>{account.googleEmail}</b><span>{account.status === "ACTIVE" ? "Connected" : "Reconnect required"}</span></div>
                <button className="secondary-action" disabled={busy} onClick={() => connect.mutate(account.id)}>Reconnect</button>
                <button className="secondary-action" disabled={busy} onClick={() => {
                  if (window.confirm("Disconnect this Google Drive account?")) disconnect.mutate(account.id);
                }}><Unplug /> Disconnect</button>
              </div>
            ))}
            <button className="primary-action compact justify-self-start" disabled={busy} onClick={() => connect.mutate(undefined)}>
              {busy ? <Loader2 className="spin" /> : <Link2 />} Connect account
            </button>
          </div>
        </section>
      </section>
    </main>
  );
}
