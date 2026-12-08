import type { DriveAccount } from "@/generated/prisma/client";

export interface ProjectDriveDetails {
  driveAccountId: string;
  rootFolderId: string;
  createdAt: Date;
  driveAccount: Pick<
    DriveAccount,
    "googleEmail" | "status" | "quotaUsed" | "quotaTotal" | "lastCheckedAt"
  >;
}

export interface FolderChange {
  account: DriveAccount;
  folderId: string;
}

export type LogError = (message: string) => void;
