import { AppError } from "@/common/errors/AppError";
import { NotFoundError } from "@/common/errors";
import { env } from "@/config/env";
import { projectRepository } from "../projects.repository";
import { driveFreeBytes } from "./settings.policy";
import { projectSettingsRepository } from "./settings.repository";
import type {
  CachedDriveQuota,
  ProjectSettings,
  SettingsInput,
  StatsRange,
} from "./settings.types";

const validateStorageLimit = (limit: bigint, used: bigint, drive?: CachedDriveQuota) => {
  if (!drive)
    throw new AppError("Attach a Drive to set a storage limit", 409, "DRIVE_NOT_ATTACHED");
  const free = driveFreeBytes(drive);
  if (drive.status !== "ACTIVE" || free === null) {
    throw new AppError("Active Drive quota is unavailable", 409, "DRIVE_QUOTA_UNAVAILABLE");
  }
  if (limit < used || limit > free) {
    throw new AppError(
      "Storage limit must cover current usage and cannot exceed Drive free space",
      409,
      "INVALID_STORAGE_LIMIT",
    );
  }
};

const settingsView = (settings: ProjectSettings) => ({
  ...settings,
  maxUploadBytes: settings.maxUploadBytes?.toString() ?? null,
  effectiveMaxUploadBytes: (settings.maxUploadBytes ?? BigInt(env.DEFAULT_UPLOAD_BYTES)).toString(),
  storageLimitBytes: settings.storageLimitBytes?.toString() ?? null,
  platformMaxUploadBytes: env.MAX_UPLOAD_BYTES.toString(),
});

const emptyUsage = () => ({ requests: 0, ok: 0, err4xx: 0, err5xx: 0, bytesIn: 0n, bytesOut: 0n });
const usageView = (usage: ReturnType<typeof emptyUsage>) => ({
  ...usage,
  bytesIn: usage.bytesIn.toString(),
  bytesOut: usage.bytesOut.toString(),
});

export const projectSettingsService = {
  getSettings: async (userId: string, projectId: string) => {
    const settings = await projectSettingsRepository.getSettings(userId, projectId);
    if (!settings) throw new NotFoundError("Project not found");
    return settingsView(settings);
  },

  updateSettings: async (userId: string, projectId: string, input: SettingsInput) => {
    const {
      allowedOrigins,
      maxUploadBytes,
      description,
      allowedContentTypes,
      allowOverwrite,
      storageLimitBytes,
      rateLimitPerMinute,
    } = input;
    const settings = await projectRepository.withLock(userId, projectId, async (tx) => {
      if (storageLimitBytes != null) {
        const { usedBytes, drive } = await projectSettingsRepository.findStorageContext(
          tx,
          projectId,
        );
        validateStorageLimit(storageLimitBytes, usedBytes, drive);
      }

      return projectSettingsRepository.updateSettings(tx, projectId, {
        allowedOrigins,
        maxUploadBytes,
        description,
        allowedContentTypes,
        allowOverwrite,
        storageLimitBytes,
        rateLimitPerMinute,
      });
    });
    return settingsView(settings);
  },

  getStats: async (userId: string, projectId: string, range: StatsRange, keyId?: string) => {
    const project = await projectSettingsRepository.findStatsProject(userId, projectId, keyId);
    if (!project)
      throw new NotFoundError(keyId ? "API key or project not found" : "Project not found");

    const unit = range === "24h" ? "hour" : "day";
    const bucketCount = range === "24h" ? 24 : range === "7d" ? 7 : 30;
    const step = unit === "hour" ? 3_600_000 : 86_400_000;
    const currentBucket = Math.floor(Date.now() / step) * step;
    const from = new Date(currentBucket - (bucketCount - 1) * step);
    const until = new Date(currentBucket + step);
    const rows = await projectSettingsRepository.findUsageBuckets(
      projectId,
      from,
      until,
      unit,
      keyId,
    );
    const byTime = new Map(rows.map((row) => [row.bucket.getTime(), row]));
    const totals = emptyUsage();
    const series = Array.from({ length: bucketCount }, (_, index) => {
      const timestamp = new Date(from.getTime() + index * step);
      const row = byTime.get(timestamp.getTime());
      const usage = row
        ? {
            requests: Number(row.requests),
            ok: Number(row.ok),
            err4xx: Number(row.err4xx),
            err5xx: Number(row.err5xx),
            bytesIn: BigInt(row.bytesIn),
            bytesOut: BigInt(row.bytesOut),
          }
        : emptyUsage();

      totals.requests += usage.requests;
      totals.ok += usage.ok;
      totals.err4xx += usage.err4xx;
      totals.err5xx += usage.err5xx;
      totals.bytesIn += usage.bytesIn;
      totals.bytesOut += usage.bytesOut;
      return { timestamp, ...usageView(usage) };
    });

    return {
      range,
      interval: unit,
      from,
      until,
      totals: usageView(totals),
      series,
      storageScope: "project",
      usedBytes: project.usedBytes.toString(),
      objectCount: project.objectCount,
      driveQuota: project.drives.map(({ driveAccountId, driveAccount }) => ({
        driveAccountId,
        status: driveAccount.status,
        used: driveAccount.quotaUsed?.toString() ?? null,
        total: driveAccount.quotaTotal?.toString() ?? null,
        free: driveFreeBytes(driveAccount)?.toString() ?? null,
        lastCheckedAt: driveAccount.lastCheckedAt,
      })),
    };
  },
};
