import { prisma } from "@/lib/prisma";
import { DriveAccountStatus } from "@/generated/prisma/enums";
import type { DriveDetailsUpsertInput } from "./drive.types";
import { ConflictError, NotFoundError } from "@/common/errors";

export const driveRepositery = {
  countConnectedDriveAccounts: async (userId: string) => {
    return prisma.driveAccount.count({
      where: {
        userId,
        status: {
          in: [DriveAccountStatus.ACTIVE, DriveAccountStatus.NEEDS_RECONNECT],
        },
      },
    });
  },

  findByGoogleSub: async (sub: string) => {
    return prisma.driveAccount.findFirst({
      where: {
        googleSub: sub,
      },
    });
  },

  driveDetailsUpsert: async (data: DriveDetailsUpsertInput, maxAccounts: number) => {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${data.googleSub}))::text`;
      const users = await tx.$queryRaw<
        unknown[]
      >`SELECT id FROM "users" WHERE id = ${data.userId}::uuid AND status = 'ACTIVE' FOR UPDATE`;
      if (!users.length) throw new NotFoundError("User not found");
      const existing = await tx.driveAccount.findFirst({
        where: { googleSub: data.googleSub, userId: data.userId },
      });
      const otherOwner = await tx.driveAccount.findFirst({
        where: { googleSub: data.googleSub, userId: { not: data.userId } },
      });
      if (otherOwner)
        throw new ConflictError("Drive account is already associated with another user");
      if (
        (!existing || existing.status === "DISCONNECT") &&
        (await tx.driveAccount.count({
          where: { userId: data.userId, status: { not: "DISCONNECT" } },
        })) >= maxAccounts
      )
        throw new ConflictError("Drive account limit reached");

      return tx.driveAccount.upsert({
        where: {
          userId_googleSub: {
            userId: data.userId,
            googleSub: data.googleSub,
          },
        },
        create: {
          userId: data.userId,
          googleSub: data.googleSub,
          googleEmail: data.googleEmail,
          refreshTokenEnc: data.refreshToken,
          scopes: data.scopes,
          quotaUsed: data.quotaUsed,
          quotaTotal: data.quotaTotal,
          lastCheckedAt: new Date(),
          status: data.status,
        },
        update: {
          googleSub: data.googleSub,
          googleEmail: data.googleEmail,
          refreshTokenEnc: data.refreshToken,
          scopes: data.scopes,
          quotaUsed: data.quotaUsed,
          quotaTotal: data.quotaTotal,
          lastCheckedAt: new Date(),
          status: data.status,
        },
        select: { id: true, googleEmail: true },
      });
    });
  },

  getDriveAccount: async (userId: string, driveId: string) => {
    return prisma.driveAccount.findFirst({
      where: {
        id: driveId,
        userId,
      },
      select: {
        id: true,
        googleEmail: true,
        googleSub: true,
        status: true,
        scopes: true,
        quotaTotal: true,
        quotaUsed: true,
        lastCheckedAt: true,
        createdAt: true,
      },
    });
  },

  getDriveAccountForSync: async (userId: string, driveId: string) => {
    return prisma.driveAccount.findFirst({
      where: {
        id: driveId,
        userId,
      },
    });
  },

  updateDriveQuota: async (data: {
    userId: string;
    driveId: string;
    quotaTotal: bigint | null;
    quotaUsed: bigint | null;
    lastCheckedAt: Date;
  }) => {
    return prisma.driveAccount.updateMany({
      where: {
        id: data.driveId,
        user: {
          id: data.userId,
        },
        status: DriveAccountStatus.ACTIVE,
      },
      data: {
        quotaTotal: data.quotaTotal,
        quotaUsed: data.quotaUsed,
        lastCheckedAt: data.lastCheckedAt,
      },
    });
  },

  disconnectDriveAccount: async (userId: string, driveId: string) => {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "driveAccounts" WHERE id = ${driveId}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
      if (
        await tx.projectDrive.count({
          where: { driveAccountId: driveId, driveAccount: { userId } },
        })
      ) {
        throw new ConflictError(
          "Detach this Drive account from all projects before disconnecting it",
        );
      }
      return tx.driveAccount.updateMany({
        where: {
          id: driveId,
          userId,
          status: {
            not: DriveAccountStatus.DISCONNECT,
          },
        },
        data: {
          status: DriveAccountStatus.DISCONNECT,
          refreshTokenEnc: null,
          scopes: [],
        },
      });
    });
  },

  findOwnedDriveAccount: async (userId: string, driveId: string) => {
    return prisma.driveAccount.findFirst({
      where: {
        id: driveId,
        user: {
          id: userId,
        },
      },
    });
  },

  findByUserId: async (userId: string) => {
    return prisma.driveAccount.findFirst({
      where: {
        userId: userId,
      },
    });
  },
};
