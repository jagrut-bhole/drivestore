"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCurrentUser } from "@/features/auth/hooks/use-auth";
import { permissions, projectsApi, type KeySettings, type KeySummary, type Permission } from "@/features/projects/projects.api";

function KeyFields({ record }: { record?: KeySummary }) {
  return (
    <>
      <label>Name<input name="name" defaultValue={record?.name} required maxLength={100} /></label>
      <fieldset className="flex gap-4">
        <legend>Permissions</legend>
        {permissions.map((permission) => (
          <label className="!flex items-center" key={permission}>
            <input className="!h-auto !w-auto" type="checkbox" name="permissions" value={permission}
              defaultChecked={record ? record.permissions.includes(permission) : permission === "READ"} />
            {permission}
          </label>
        ))}
      </fieldset>
      <label>Expiration (UTC, optional)
        <input type="datetime-local" name="expiresAt" defaultValue={record?.expiresAt?.slice(0, 16)} />
      </label>
    </>
  );
}

function readKeyFields(form: FormData): KeySettings {
  const expiresAt = String(form.get("expiresAt"));
  return {
    name: String(form.get("name")),
    permissions: form.getAll("permissions") as Permission[],
    expiresAt: expiresAt ? new Date(`${expiresAt}Z`).toISOString() : null,
  };
}

function KeyUsage({ projectId, keyId }: { projectId: string; keyId: string }) {
  const detail = useQuery({
    queryKey: ["projects", projectId, "keys", keyId],
    queryFn: () => projectsApi.keyDetail(projectId, keyId),
  });
  if (detail.isPending) return <p>Loading usage…</p>;
  if (detail.error) return <p role="alert">{detail.error.message}</p>;
  const usage = detail.data?.usage ?? [];
  return usage.length ? (
    <ul className="max-h-48 overflow-auto text-sm">
      {usage.map((row) => <li key={row.hour}>{new Date(row.hour).toLocaleString()} · {row.requests} requests</li>)}
    </ul>
  ) : <p>No requests recorded in the last seven days.</p>;
}

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const client = useQueryClient();
  const router = useRouter();
  const queryKey = ["projects", projectId];
  const { data: user } = useCurrentUser();
  const project = useQuery({ queryKey, queryFn: () => projectsApi.detail(projectId) });
  const [secret, setSecret] = useState<string>();
  const [selectedKey, setSelectedKey] = useState<string>();
  const mutate = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: ["projects"] }),
      client.invalidateQueries({ queryKey: ["project-keys"] }),
    ]),
  });
  const check = useMutation({ mutationFn: () => projectsApi.check(projectId) });
  const data = project.data;
  if (!data) return <main className="dashboard-content">
    <Link href="/projects">Back to projects</Link>
    <p role={project.error ? "alert" : "status"}>{project.error?.message ?? "Loading project…"}</p>
  </main>;
  const drive = data.drives[0];
  const accounts = user?.driveAccounts.filter((account) => account.status === "ACTIVE") ?? [];

  return (
    <main className="dashboard-content grid gap-5">
      <Link className="text-green-800 underline" href="/projects">Back to projects</Link>
      <h1 className="text-3xl font-bold">{data.name}</h1>
      {data.description && <p className="whitespace-pre-wrap break-words">{data.description}</p>}
      {mutate.error && <p className="form-error" role="alert">{mutate.error.message}</p>}
      <section className="drive-card grid gap-4">
        <h2>Settings and usage</h2>
        <p>{data.usage.requests} requests · {data.usage.bytesIn} bytes in · {data.usage.bytesOut} bytes out</p>
        <p>Allowed origins: {data.allowedOrigins.join(", ") || "None configured"}</p>
        <p>Upload limit: {data.maxUploadBytes ? `${data.maxUploadBytes} bytes` : "None configured"}</p>
        <form className="auth-card" onSubmit={(event) => {
          event.preventDefault();
          const name = String(new FormData(event.currentTarget).get("name"));
          mutate.mutate(() => projectsApi.rename(projectId, name));
        }}>
          <label>Project name<input key={data.name} name="name" defaultValue={data.name} required maxLength={100} /></label>
          <button className="secondary-action" disabled={mutate.isPending}>Save name</button>
        </form>
      </section>
      <section className="drive-card grid gap-4">
        <h2>Project Drive</h2>
        {drive ? (
          <>
            <p>{drive.email} · {drive.status}</p>
            <p className="break-all">Folder ID: {drive.rootFolderId}</p>
            <p>Quota used: {drive.quota.used ?? "Unknown"} / {drive.quota.total ?? "Unknown"} bytes</p>
            <div className="flex flex-wrap gap-2">
              <button className="secondary-action" disabled={check.isPending} onClick={() => check.mutate()}>Check folder</button>
              <button className="secondary-action" disabled={mutate.isPending} onClick={() => {
                if (window.confirm("Detach this Drive and leave the folder in Google Drive?")) {
                  mutate.mutate(() => projectsApi.detach(projectId, drive.driveAccountId));
                }
              }}>Detach</button>
            </div>
            {check.error && <p role="alert">{check.error.message}</p>}
            {check.data && <p role="status">{check.data.healthy ? "Folder is available." : check.data.trashed ? "Folder is in the trash." : "Folder is missing or inaccessible."}</p>}
          </>
        ) : accounts.length ? (
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
            event.preventDefault();
            const account = String(new FormData(event.currentTarget).get("driveAccountId"));
            check.reset();
            mutate.mutate(() => projectsApi.attach(projectId, account));
          }}>
            <label className="grid gap-1">Google Drive account
              <select className="rounded border p-2" name="driveAccountId" required>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.googleEmail}</option>)}
              </select>
            </label>
            <button className="secondary-action" disabled={mutate.isPending}>Attach Drive</button>
          </form>
        ) : <Link className="underline" href="/dashboard">Connect a Google Drive account</Link>}
      </section>
      <section className="drive-card grid gap-4">
        <h2>API keys</h2>
        {secret && <div className="account-row flex-wrap" role="status">
          <div className="min-w-0 flex-1"><p>Copy this secret now. It is shown once.</p><code className="break-all">{secret}</code></div>
          <button className="secondary-action" onClick={() => setSecret(undefined)}>Dismiss</button>
        </div>}
        <form className="auth-card" onSubmit={(event) => {
          event.preventDefault();
          const { expiresAt, ...settings } = readKeyFields(new FormData(event.currentTarget));
          mutate.mutate(async () => {
            const result = await projectsApi.createKey(projectId, { ...settings, expiresAt: expiresAt ?? undefined });
            setSecret(result.key);
          });
        }}>
          <KeyFields />
          <button className="secondary-action" disabled={mutate.isPending}>Create API key</button>
        </form>
        {data.keys.map((record) => (
          <article className="grid gap-3 rounded-lg border p-4" key={record.id}>
            <b>{record.name} · {record.status}</b>
            <p className="text-sm">Prefix {record.keyPrefix} · {record.permissions.join(", ")} · {record.requests24h} requests in 24h</p>
            <p className="text-sm">Last used: {record.lastUsedAt ? new Date(record.lastUsedAt).toLocaleString() : "Never"}</p>
            <div className="flex flex-wrap gap-2">
              <button className="secondary-action" onClick={() => setSelectedKey(selectedKey === record.id ? undefined : record.id)}>Details</button>
              {!record.revokedAt && <>
                <button className="secondary-action" disabled={mutate.isPending} onClick={() =>
                  mutate.mutate(() => projectsApi.updateKey(projectId, record.id, { isActive: !record.isActive }))
                }>{record.isActive ? "Pause" : "Resume"}</button>
                <button className="secondary-action" disabled={mutate.isPending} onClick={() => {
                  if (!window.confirm("Rotate this key? The old secret will stop working.")) return;
                  mutate.mutate(async () => setSecret((await projectsApi.rotate(projectId, record.id)).key));
                }}>Rotate</button>
                <button className="secondary-action" disabled={mutate.isPending} onClick={() => {
                  if (window.confirm("Permanently revoke this API key?")) mutate.mutate(() => projectsApi.revoke(projectId, record.id));
                }}>Revoke</button>
              </>}
            </div>
            {selectedKey === record.id && <>
              <KeyUsage projectId={projectId} keyId={record.id} />
              {!record.revokedAt && <form className="auth-card" onSubmit={(event) => {
                event.preventDefault();
                const settings = readKeyFields(new FormData(event.currentTarget));
                const existingExpiration = record.expiresAt?.slice(0, 16);
                if (settings.expiresAt?.slice(0, 16) === existingExpiration) delete settings.expiresAt;
                mutate.mutate(() => projectsApi.updateKey(projectId, record.id, settings));
              }}>
                <KeyFields record={record} />
                <button className="secondary-action" disabled={mutate.isPending}>Save key settings</button>
              </form>}
            </>}
          </article>
        ))}
      </section>
      <section className="drive-card">
        <h2>Delete project</h2>
        <form className="auth-card" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          mutate.mutate(async () => {
            await projectsApi.delete(projectId, String(form.get("confirmName")), form.has("trash"));
            router.replace("/projects");
          });
        }}>
          <label>Type {data.name} to confirm<input name="confirmName" required /></label>
          <label className="!flex items-center"><input className="!h-auto !w-auto" type="checkbox" name="trash" /> Move the project folder to Google Drive trash</label>
          <button className="secondary-action" disabled={mutate.isPending}>Delete project</button>
        </form>
      </section>
    </main>
  );
}
