import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { projectDriveSelect, projectWhere } from "../projects.repository";
import type { ProjectSettings, UsageBucket } from "./settings.types";

const settingsSelect = {
  allowedOrigins: true,
  maxUploadBytes: true,
  description: true,
  allowedContentTypes: true,
  allowOverwrite: true,
  storageLimitBytes: true,
  rateLimitPerMinute: true,
} satisfies Prisma.ProjectSelect;

export const projectSettingsRepository = {
  getSettings: async (userId: string, projectId: string) => {
    return prisma.project.findFirst({
      where: projectWhere(userId, projectId),
      select: settingsSelect,
    });
  },

  findStorageContext: async (tx: Prisma.TransactionClient, projectId: string) => {
    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { usedBytes: true, drives: { take: 1, select: projectDriveSelect } },
    });
    return { usedBytes: project.usedBytes, drive: project.drives[0]?.driveAccount };
  },

  updateSettings: async (
    tx: Prisma.TransactionClient,
    projectId: string,
    settings: Partial<ProjectSettings>,
  ) => {
    return tx.project.update({
      where: { id: projectId },
      data: settings,
      select: settingsSelect,
    });
  },

  findStatsProject: async (userId: string, projectId: string, keyId?: string) => {
    return prisma.project.findFirst({
      where: {
        ...projectWhere(userId, projectId),
        ...(keyId ? { apiKeys: { some: { id: keyId } } } : {}),
      },
      select: { usedBytes: true, objectCount: true, drives: { select: projectDriveSelect } },
    });
  },

  findUsageBuckets: async (
    projectId: string,
    from: Date,
    until: Date,
    unit: "hour" | "day",
    keyId?: string,
  ) => {
    const keyFilter = keyId ? Prisma.sql`AND "keyId" = ${keyId}::uuid` : Prisma.empty;
    const fromUtc = from.toISOString().slice(0, -1);
    const untilUtc = until.toISOString().slice(0, -1);
    return prisma.$queryRaw<UsageBucket[]>`
      SELECT date_trunc(${unit}::text, "hour") AS bucket,
        SUM("requests") AS requests, SUM("ok") AS ok,
        SUM("err4xx") AS "err4xx", SUM("err5xx") AS "err5xx",
        SUM("bytesIn")::text AS "bytesIn", SUM("bytesOut")::text AS "bytesOut"
      FROM "usageHourly"
      WHERE "projectId" = ${projectId}::uuid
        AND "hour" >= ${fromUtc}::timestamp AND "hour" < ${untilUtc}::timestamp
        ${keyFilter}
      GROUP BY 1 ORDER BY 1
    `;
  },
};
