import { env } from "@/config/env";
import { AppError } from "@/common/errors/AppError";
import type {
  CachedDriveQuota,
  ProjectDataRequest,
  ProjectUpload,
  RequestPolicySettings,
  UploadPolicySettings,
} from "./settings.types";

export const normalizeOrigin = (value: string) => {
  const origin = value.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/?#\\]+$/i.test(origin)) return null;
  try {
    const url = new URL(origin);
    if (url.username || url.password || origin.includes("@") || url.hostname.includes("*"))
      return null;
    if (url.protocol === "http:" && url.hostname !== "localhost") return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
};

export const driveFreeBytes = (drive?: Pick<CachedDriveQuota, "quotaTotal" | "quotaUsed">) => {
  if (!drive || drive.quotaTotal === null || drive.quotaUsed === null) return null;
  const free = drive.quotaTotal - drive.quotaUsed;
  return free > 0n ? free : 0n;
};

export const projectDataPolicy = {
  assertRequest: (settings: RequestPolicySettings, request: ProjectDataRequest) => {
    if (request.origin !== undefined && !settings.allowedOrigins.includes("*")) {
      const origin = normalizeOrigin(request.origin);
      if (!origin || !settings.allowedOrigins.includes(origin)) {
        throw new AppError("Origin is not allowed for this project", 403, "ORIGIN_NOT_ALLOWED");
      }
    }
    if (
      request.keyRequestsThisMinute >= request.keyLimitPerMinute ||
      (settings.rateLimitPerMinute !== null &&
        request.projectRequestsThisMinute >= settings.rateLimitPerMinute)
    ) {
      throw new AppError("Too many requests", 429, "RATE_LIMITED");
    }
  },

  assertUpload: (settings: UploadPolicySettings, upload: ProjectUpload) => {
    const limit = settings.maxUploadBytes ?? BigInt(env.DEFAULT_UPLOAD_BYTES);
    if (upload.size < 0n || upload.size > limit || upload.size > BigInt(env.MAX_UPLOAD_BYTES)) {
      throw new AppError("File exceeds the upload limit", 413, "UPLOAD_LIMIT_EXCEEDED");
    }
    if (upload.existingSize !== null && !settings.allowOverwrite) {
      throw new AppError("An object already exists at this key", 409, "OVERWRITE_DISABLED");
    }
    const mediaType = upload.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    const typePattern = `${mediaType.split("/")[0]}/*`;
    if (
      settings.allowedContentTypes.length &&
      (!/^[^\s/]+\/[^\s/*]+$/.test(mediaType) ||
        !settings.allowedContentTypes.some((type) => type === mediaType || type === typePattern))
    ) {
      throw new AppError(
        "Content type is not allowed for this project",
        415,
        "CONTENT_TYPE_NOT_ALLOWED",
      );
    }
    const increase = upload.size - (upload.existingSize ?? 0n);
    if (
      settings.storageLimitBytes !== null &&
      increase > 0n &&
      settings.usedBytes + increase > settings.storageLimitBytes
    ) {
      throw new AppError("Project storage limit exceeded", 409, "STORAGE_LIMIT_EXCEEDED");
    }
    if (upload.driveFreeBytes !== null && upload.size > upload.driveFreeBytes) {
      throw new AppError(
        "Google Drive does not have enough free space",
        409,
        "DRIVE_QUOTA_EXCEEDED",
      );
    }
  },
};
