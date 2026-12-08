import { prisma } from "@/lib/prisma";
import type { UpdateProfileInput } from "./users.types";

type UpdateUserData = UpdateProfileInput & {
  emailVerified?: boolean;
};

export const userRepository = {
  getUserDetailsById: async (userId: string) => {
    return await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        status: true,
        createdAt: true,
        session: {
          where: {
            userId,
          },
          select: {
            ipAddress: true,
            userAgent: true,
            revokedAt: true,
            createdAt: true,
          },
        },
        driveAccounts: {
          where: {
            userId,
          },
          select: {
            id: true,
            googleEmail: true,
            scopes: true,
            status: true,
            quotaTotal: true,
            quotaUsed: true,
            lastCheckedAt: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        projects: {
          where: {
            userId,
          },
          select: {
            id: true,
            name: true,
            createdAt: true,
          },
        },
      },
    });
  },

  findById: async (userId: string) => {
    return prisma.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        accounts: {
          where: {
            providerId: "credential",
          },
          select: {
            passwordHash: true,
          },
        },
      },
    });
  },

  findByEmail: async (email: string) => {
    return prisma.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
      },
    });
  },

  updateProfile: async (userId: string, data: UpdateUserData) => {
    return prisma.user.update({
      where: {
        id: userId,
      },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        status: true,
        updatedAt: true,
      },
    });
  },

  updatePassword: async (userId: string, passwordHash: string) => {
    return prisma.account.updateMany({
      where: {
        userId,
        providerId: "credential",
      },
      data: {
        passwordHash,
      },
    });
  },

  deleteAccount: async (userId: string) => {
    return prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: {
          id: userId,
        },
        data: {
          status: "DELETED",
        },
      });

      await tx.project.deleteMany({
        where: {
          userId,
        },
      });

      await tx.session.deleteMany({
        where: {
          userId,
        },
      });

      await tx.driveAccount.deleteMany({
        where: {
          userId,
        },
      });
    });
  },

  findDriveByUserId: async (userId: string) => {
    return prisma.driveAccount.findFirst({
      where: {
        userId: userId,
      },
      select: {
        id: true,
        refreshTokenEnc: true,
      },
    });
  },

  activeSession: async (tokenHash: string) => {
    return prisma.session.findMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      select: {
        id: true,
        createdAt: true,
        ipAddress: true,
        lastActivityAt: true,
        expiresAt: true,
        userAgent: true,
      },
    });
  },

  deleteSession: async (tokenHash: string) => {
    const now = new Date();

    return prisma.session.update({
      where: {
        tokenHash,
      },
      data: {
        revokedAt: now,
      },
    });
  },
};
