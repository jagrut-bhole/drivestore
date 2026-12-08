import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { NotFoundError } from "@/common/errors";

export const projectWhere = (userId: string, projectId: string) => ({
  id: projectId,
  userId,
  deletedAt: null,
});

export const projectDriveSelect = {
  driveAccountId: true,
  rootFolderId: true,
  createdAt: true,
  driveAccount: {
    select: {
      googleEmail: true,
      status: true,
      quotaUsed: true,
      quotaTotal: true,
      lastCheckedAt: true,
    },
  },
} satisfies Prisma.ProjectDriveSelect;

export const projectRepository = {
  create: (userId: string, name: string) => prisma.project.create({ data: { userId, name } }),
  list: (userId: string) =>
    prisma.project.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "desc" },
    }),
  find: (userId: string, projectId: string) =>
    prisma.project.findFirst({
      where: projectWhere(userId, projectId),
      include: { drives: { select: projectDriveSelect } },
    }),
  usage: (projectId: string) =>
    prisma.usageHourly.aggregate({
      where: { projectId },
      _sum: { requests: true, ok: true, err4xx: true, err5xx: true, bytesIn: true, bytesOut: true },
    }),
  withLock: <T>(
    userId: string,
    projectId: string,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ) => {
    return prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<unknown[]>`
        SELECT id FROM "projects" WHERE id = ${projectId}::uuid
        AND "userId" = ${userId}::uuid AND "deletedAt" IS NULL FOR UPDATE
      `;
        if (!rows.length) throw new NotFoundError("Project not found");
        return operation(tx);
      },
      { timeout: 30_000 },
    );
  },
  lockDrive: async (tx: Prisma.TransactionClient, userId: string, driveAccountId: string) => {
    await tx.$queryRaw`
      SELECT id FROM "driveAccounts" WHERE id = ${driveAccountId}::uuid
      AND "userId" = ${userId}::uuid FOR UPDATE
    `;
    return tx.driveAccount.findFirst({ where: { id: driveAccountId, userId } });
  },
  findProjectName: async (tx: Prisma.TransactionClient, projectId: string) => {
    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { name: true },
    });
    return project.name;
  },

  rename: async (userId: string, projectId: string, name: string) => {
    return projectRepository.withLock(userId, projectId, (tx) =>
      tx.project.update({ where: { id: projectId }, data: { name } }),
    );
  },

  listAttachments: async (tx: Prisma.TransactionClient, projectId: string) => {
    return tx.projectDrive.findMany({ where: { projectId }, orderBy: { driveAccountId: "asc" } });
  },

  hasAttachment: async (tx: Prisma.TransactionClient, projectId: string) => {
    return (await tx.projectDrive.count({ where: { projectId } })) > 0;
  },

  addAttachment: async (
    tx: Prisma.TransactionClient,
    projectId: string,
    driveAccountId: string,
    rootFolderId: string,
  ) => {
    return tx.projectDrive.create({
      data: { projectId, driveAccountId, rootFolderId },
      select: projectDriveSelect,
    });
  },

  hasLiveObjects: async (tx: Prisma.TransactionClient, projectId: string) => {
    return (await tx.storedObject.count({ where: { projectId, status: { not: "DELETED" } } })) > 0;
  },

  removeAttachment: async (
    tx: Prisma.TransactionClient,
    projectId: string,
    driveAccountId: string,
  ) => {
    const result = await tx.projectDrive.deleteMany({ where: { projectId, driveAccountId } });
    return result.count > 0;
  },

  deleteProject: async (tx: Prisma.TransactionClient, projectId: string, deletedAt: Date) => {
    await tx.apiKeys.updateMany({
      where: { projectId, revokedAt: null },
      data: { revokedAt: deletedAt, isActive: false },
    });
    await tx.projectDrive.deleteMany({ where: { projectId } });
    await tx.project.update({ where: { id: projectId }, data: { deletedAt } });
  },
  attached: (userId: string, projectId: string) =>
    prisma.projectDrive.findMany({
      where: { projectId, project: projectWhere(userId, projectId) },
      include: { driveAccount: true },
    }),
};
