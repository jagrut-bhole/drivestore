"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Cloud, Database, HardDrive, Link2, Loader2, LogOut, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useCurrentUser, useLogout } from "@/features/auth/hooks/use-auth";
import { driveApi } from "@/features/drive/drive.api";
import { ApiError } from "@/utils/apiError";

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
  const { data: user, refetch } = useCurrentUser();
  const logout = useLogout();
  const [busy, setBusy] = useState(false);
  const drive = user?.driveAccounts.find((account) => account.status !== "DISCONNECT");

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

  async function connect() {
    setBusy(true);
    try {
      const { url } = await driveApi.connect();
      window.location.assign(url);
    } catch (cause) {
      toast.add({ type: "error", title: "Could not start connection", description: cause instanceof ApiError ? cause.message : "Please try again." });
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!drive || !window.confirm("Disconnect this Google Drive account?")) return;
    setBusy(true);
    try {
      await driveApi.disconnect(drive.id);
      await refetch();
      toast.add({ type: "success", title: "Drive disconnected", description: "You can connect another account at any time." });
    } catch (cause) {
      toast.add({ type: "error", title: "Could not disconnect", description: cause instanceof ApiError ? cause.message : "Please try again." });
    } finally { setBusy(false); }
  }

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Cloud /></span> DriveStore</div>
        <div className="topbar-actions"><span className="avatar">{user?.name?.[0]?.toUpperCase()}</span><span className="user-label"><b>{user?.name}</b><small>{user?.email}</small></span><button className="icon-button" title="Sign out" onClick={() => logout.mutate(undefined, { onSuccess: () => router.replace("/signup") })}><LogOut /></button></div>
      </header>
      <section className="dashboard-content">
        <div className="welcome"><div><p className="eyebrow">OVERVIEW</p><h1>Good to see you, {user?.name?.split(" ")[0]}.</h1><p>Manage the Google Drive account that powers your DriveStore workspace.</p></div><span className="security-pill"><ShieldCheck /> Session protected</span></div>
        <div className="metric-grid">
          <article className="metric"><span><Link2 /></span><div><small>Connection</small><strong>{drive ? "Connected" : "Not connected"}</strong></div></article>
          <article className="metric"><span><Database /></span><div><small>Storage used</small><strong>{bytes(drive?.quotaUsed ?? null)}</strong></div></article>
          <article className="metric"><span><HardDrive /></span><div><small>Total capacity</small><strong>{bytes(drive?.quotaTotal ?? null)}</strong></div></article>
        </div>
        <section className="drive-card">
          <div className="drive-card-heading"><div><p className="eyebrow">GOOGLE DRIVE</p><h2>{drive ? "Your Drive is connected" : "Connect your storage"}</h2><p>{drive ? "DriveStore is ready to securely store files in your dedicated folder." : "Link one Google account to activate your DriveStore workspace."}</p></div><span className={drive ? "status connected" : "status"}><i />{drive ? "Connected" : "Disconnected"}</span></div>
          {drive ? (
            <div className="account-row"><div className="google-mark">G</div><div className="account-copy"><b>{drive.googleEmail}</b><span>Google Drive · Connected {new Date(drive.createdAt).toLocaleDateString()}</span></div><button className="secondary-action" disabled={busy} onClick={disconnect}>{busy ? <Loader2 className="spin" /> : <Unplug />} Disconnect</button></div>
          ) : (
            <div className="connect-area"><div className="drive-illustration"><Cloud /></div><div><b>Connect Google Drive</b><p>You’ll be sent to Google to approve access. DriveStore only requests the permissions it needs.</p></div><button className="primary-action compact" disabled={busy} onClick={connect}>{busy ? <Loader2 className="spin" /> : <Link2 />} Connect account</button></div>
          )}
        </section>
      </section>
    </main>
  );
}
