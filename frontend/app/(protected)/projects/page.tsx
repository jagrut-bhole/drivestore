"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { projectsApi } from "@/features/projects/projects.api";

export default function ProjectsPage() {
  const router = useRouter();
  const client = useQueryClient();
  const projects = useQuery({ queryKey: ["projects"], queryFn: projectsApi.list });
  const keys = useQuery({ queryKey: ["project-keys"], queryFn: projectsApi.overview });
  const create = useMutation({
    mutationFn: projectsApi.create,
    onSuccess: async (project) => {
      await client.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/projects/${project.id}`);
    },
  });

  return (
    <main className="dashboard-content grid gap-5">
      <Link className="text-green-800 underline" href="/dashboard">Back to dashboard</Link>
      <h1 className="text-3xl font-bold">Projects</h1>
      <section className="drive-card grid gap-4">
        <form className="auth-card" onSubmit={(event) => {
          event.preventDefault();
          create.mutate(String(new FormData(event.currentTarget).get("name")));
        }}>
          <label>New project name<input name="name" required maxLength={100} /></label>
          <button className="primary-action compact" disabled={create.isPending}>Create project</button>
          {create.error && <p role="alert">{create.error.message}</p>}
        </form>
        {projects.isPending && <p>Loading projects…</p>}
        {projects.error && <p role="alert">{projects.error.message}</p>}
        {projects.data?.length === 0 && <p>No projects yet.</p>}
        {projects.data?.map((project) => (
          <Link key={project.id} className="account-row font-semibold" href={`/projects/${project.id}`}>{project.name}</Link>
        ))}
      </section>
      <section className="drive-card grid gap-3">
        <h2>API keys across projects</h2>
        {keys.isPending && <p>Loading keys…</p>}
        {keys.error && <p role="alert">{keys.error.message}</p>}
        {keys.data?.length === 0 && <p>No API keys yet.</p>}
        {keys.data?.map((key) => (
          <article className="account-row" key={key.id}>
            <div className="account-copy"><b>{key.name} · {key.status}</b>
              <span>{key.project.name} · Prefix {key.keyPrefix} · {key.requests24h} requests in 24h</span>
            </div>
            {!key.project.deletedAt && <Link href={`/projects/${key.project.id}`} className="secondary-action">Open project</Link>}
          </article>
        ))}
      </section>
    </main>
  );
}
