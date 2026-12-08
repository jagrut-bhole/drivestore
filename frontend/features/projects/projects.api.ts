import { apiClient } from "@/lib/apiClient";

export const permissions = ["READ", "WRITE", "DELETE"] as const;
export type Permission = typeof permissions[number];

export interface Project {
  id: string;
  name: string;
  description: string | null;
  allowedOrigins: string[];
  maxUploadBytes: string | null;
}

export interface KeySummary {
  id: string;
  name: string;
  keyPrefix: string;
  permissions: Permission[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  requests24h: number;
  isActive: boolean;
  revokedAt: string | null;
  status: "ACTIVE" | "PAUSED" | "EXPIRED" | "REVOKED";
}

export interface KeySettings {
  name: string;
  permissions: Permission[];
  expiresAt?: string | null;
}

export interface DriveAttachment {
  driveAccountId: string;
  email: string;
  status: string;
  rootFolderId: string;
  quota: { used: string | null; total: string | null };
}

interface ProjectDetail extends Project {
  drives: DriveAttachment[];
  keys: KeySummary[];
  usage: { requests: number; bytesIn: string; bytesOut: string };
}

function send<T>(path: string, method: string, body?: unknown) {
  return apiClient<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}

const projectPath = (id: string) => `/projects/${id}`;
const keysPath = (id: string) => `${projectPath(id)}/api-keys`;
const keyPath = (id: string, keyId: string) => `${keysPath(id)}/${keyId}`;

export const projectsApi = {
  list: () => apiClient<Project[]>("/projects"),
  create: (name: string) => send<Project>("/projects", "POST", { name }),
  detail: (id: string) => apiClient<ProjectDetail>(projectPath(id)),
  rename: (id: string, name: string) => send<Project>(projectPath(id), "PATCH", { name }),
  delete: (id: string, confirmName: string, deleteDriveFiles: boolean) =>
    send(projectPath(id), "DELETE", { confirmName, deleteDriveFiles }),
  attach: (id: string, driveAccountId: string) =>
    send<DriveAttachment>(`${projectPath(id)}/drive`, "PUT", { driveAccountId }),
  detach: (id: string, driveAccountId: string) => send(`${projectPath(id)}/drive/${driveAccountId}`, "DELETE"),
  check: (id: string) => send<{ healthy: boolean; exists: boolean; trashed: boolean }>(
    `${projectPath(id)}/drive/check`, "POST",
  ),
  overview: () => apiClient<(KeySummary & { project: { id: string; name: string; deletedAt: string | null } })[]>("/api-keys"),
  createKey: (id: string, settings: KeySettings) => send<KeySummary & { key: string }>(keysPath(id), "POST", settings),
  keyDetail: (id: string, keyId: string) => apiClient<KeySummary & {
    usage: { hour: string; requests: number; ok: number; err4xx: number; err5xx: number }[];
  }>(keyPath(id, keyId)),
  updateKey: (id: string, keyId: string, settings: Partial<KeySettings> & { isActive?: boolean }) =>
    send<KeySummary>(keyPath(id, keyId), "PATCH", settings),
  rotate: (id: string, keyId: string) => send<KeySummary & { key: string }>(`${keyPath(id, keyId)}/rotate`, "POST"),
  revoke: (id: string, keyId: string) => send(keyPath(id, keyId), "DELETE"),
};
