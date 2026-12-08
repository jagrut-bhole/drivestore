import type { Project } from "@/generated/prisma/client";
import type { z } from "zod";
import type { statsQuery, updateProjectSettingsInput } from "./settings.schema";

export type SettingsInput = z.output<typeof updateProjectSettingsInput>;
export type StatsRange = z.output<typeof statsQuery>["range"];
export type ProjectSettings = Pick<
  Project,
  | "allowedOrigins"
  | "maxUploadBytes"
  | "description"
  | "allowedContentTypes"
  | "allowOverwrite"
  | "storageLimitBytes"
  | "rateLimitPerMinute"
>;

export interface CachedDriveQuota {
  status: string;
  quotaTotal: bigint | null;
  quotaUsed: bigint | null;
}

export interface UsageBucket {
  bucket: Date;
  requests: bigint;
  ok: bigint;
  err4xx: bigint;
  err5xx: bigint;
  bytesIn: string;
  bytesOut: string;
}

export type RequestPolicySettings = Pick<ProjectSettings, "allowedOrigins" | "rateLimitPerMinute">;

export interface ProjectDataRequest {
  origin?: string;
  projectRequestsThisMinute: number;
  keyRequestsThisMinute: number;
  keyLimitPerMinute: number;
}

export type UploadPolicySettings = Pick<
  ProjectSettings,
  "maxUploadBytes" | "storageLimitBytes" | "allowedContentTypes" | "allowOverwrite"
> &
  Pick<Project, "usedBytes">;

export interface ProjectUpload {
  size: bigint;
  contentType: string;
  existingSize: bigint | null;
  driveFreeBytes: bigint | null;
}
