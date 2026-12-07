import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { CreateUserData, VerificationData } from "./auth.types";

const verificationType = "EMAIL_VERIFICATION";
const passwordResetType = "PASSWORD_RESET";
const verificationUserSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  status: true,
  createdAt: true,
} as const;

function createVerification(
  tx: Prisma.TransactionClient,
  email: string,
  verification: VerificationData,
) {
  return tx.verification.create({
    data: { identifier: email, type: verificationType, ...verification },
  });
}

async function lockVerificationUser(
  tx: Prisma.TransactionClient,
  email: string,
) {
  // Serialize resend and verification for the same account.
  await tx.$queryRaw`
    SELECT id
    FROM "users"
    WHERE email = ${email}
    FOR UPDATE
    `;

  await prisma.user.findFirst({
    where: {
      email,
    },
    select: {
      id: true,
    },
  });
  return tx.user.findUnique({
    where: { email },
    select: verificationUserSelect,
  });
}

async function lockActiveUser(tx: Prisma.TransactionClient, userId: string) {
  const users = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "users" WHERE id = ${userId}::uuid AND status = 'ACTIVE' FOR UPDATE
  `;
  return users.length > 0;
}

async function updatePasswordAndRevokeSessions(
  tx: Prisma.TransactionClient,
  userId: string,
  accountId: string,
  passwordHash: string,
  now: Date,
  keepSessionId?: string,
) {
  await tx.account.update({
    where: {
      id: accountId,
    },
    data: {
      passwordHash,
    },
  });

  await tx.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(keepSessionId ? {
        id: {
          not: keepSessionId
        }
      } : {}),
    },
    data: {
      revokedAt: now,
    },
  });

  await tx.verification.updateMany({
    where: {
      identifier: {
        startsWith: `${userId}:`,
      },
      type: passwordResetType,
      usedAt: null,
      expiresAt: {
        gt: now,
      },
    },
    data: {
      expiresAt: now,
    },
  });
}

export const authRepositery = {
  findById: async (userId: string) => {
    return prisma.user.findUnique({
      where: {
        id: userId,
      },
    });
  },

  findByEmail: async (email: string) => {
    return prisma.user.findUnique({
      where: {
        email,
      },
    });
  },

  createUserWithCredentials: async (
    data: CreateUserData,
    verification: VerificationData,
  ) => {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          avatarSeed: data.avatarSeed,
        },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.account.create({
        data: {
          userId: user.id,
          providerId: "credentials",
          providerAccountId: data.email,
          passwordHash: data.passwordHash,
        },
      });
      await createVerification(tx, user.email, verification);
      return user;
    });
  },

  replaceEmailVerification: async (
    email: string,
    verification: VerificationData,
  ) => {
    return prisma.$transaction(async (tx) => {
      const user = await lockVerificationUser(tx, email);
      if (!user || user.emailVerified || user.status !== "ACTIVE") return null;

      const now = new Date();
      const recent = await tx.verification.findFirst({
        where: {
          identifier: email,
          type: verificationType,
          createdAt: { gt: new Date(now.getTime() - 60_000) },
        },
        select: { id: true },
      });
      if (recent) return null;

      await tx.verification.updateMany({
        where: {
          identifier: email,
          type: verificationType,
          usedAt: null,
        },
        data: {
          expiresAt: now,
        },
      });
      await createVerification(tx, email, verification);
      return user;
    });
  },

  verifyEmail: async <T>(
    tokenHash: string,
    createSession: (userId: string, tx: Prisma.TransactionClient) => Promise<T>,
  ) => {
    return prisma.$transaction(async (tx) => {
      const verification = await tx.verification.findUnique({
        where: { tokenHash },
      });

      if (!verification || verification.type !== verificationType) return null;

      const user = await lockVerificationUser(tx, verification.identifier);

      if (!user || user.emailVerified || user.status !== "ACTIVE") return null;

      const now = new Date();
      const claimed = await tx.verification.updateMany({
        where: {
          id: verification.id,
          usedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return null;

      await tx.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      });
      return {
        user: { ...user, emailVerified: true },
        sessionResult: await createSession(user.id, tx),
      };
    });
  },

  findCredentialsAccount: async (email: string) => {
    return prisma.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        status: true,
        createdAt: true,
        accounts: {
          where: {
            providerId: "credentials",
          },
          select: {
            id: true,
            providerId: true,
            providerAccountId: true,
            passwordHash: true,
          },
        },
      },
    });
  },

  revokedSession: async (tokenHash: string) => {
    return prisma.session.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  },

  revokedAllSessions: async (userId: string) => {
    return prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  },

  createSessionWithCurrentCredentials: async <T>(
    userId: string,
    accountId: string,
    passwordHash: string,
    createSession: (tx: Prisma.TransactionClient) => Promise<T>,
  ) => {
    return prisma.$transaction(async (tx) => {
      if (!(await lockActiveUser(tx, userId))) return null;

      const account = await tx.account.findFirst({
        where: { id: accountId, userId, passwordHash },
        select: { id: true },
      });
      return account ? createSession(tx) : null;
    });
  },

  createPasswordReset: async (
    email: string,
    verification: VerificationData,
  ) => {
    return prisma.$transaction(async (tx) => {
      const user = await lockVerificationUser(tx, email);
      if (!user || user.status !== "ACTIVE" || !user.emailVerified) return null;

      const account = await tx.account.findFirst({
        where: {
          userId: user.id,
          providerId: "credentials",
          passwordHash: {
            not: null
          },
        },
        select: {
          id: true
        },
      });
      
      if (!account) return null;

      const now = new Date();
      
      const scope = {
        identifier: `${user.id}:${user.email}`,
        type: passwordResetType,
      } as const;
      
      const recent = await tx.verification.findFirst({
        where: {
          ...scope,
          createdAt: {
            gt: new Date(now.getTime() - 60_000)
          },
        },
        select: {
          id: true
        },
      });
      
      if (recent) return null;

      await tx.verification.updateMany({
        where: {
          ...scope,
          usedAt: null,
          expiresAt: {
            gt: now
          }
        },
        data: {
          expiresAt: now
        },
      });
      await tx.verification.create({
        data: {
          ...scope,
          ...verification
        }
      });
      return user;
    });
  },

  resetPassword: async (tokenHash: string, passwordHash: string) => {
    return prisma.$transaction(async (tx) => {
      const reset = await tx.verification.findUnique({
        where: {
          tokenHash
        }
      });
      if (!reset || reset.type !== passwordResetType || reset.usedAt)
        return false;
      
      const [userId, email] = reset.identifier.split(":");
      if (!userId || !email) return false;

      const user = await lockVerificationUser(tx, email);
      if (
        user?.id !== userId ||
        !user.emailVerified ||
        user.status !== "ACTIVE"
      )
        return false;

      const account = await tx.account.findFirst({
        where: {
          userId,
          providerId: "credentials",
          passwordHash: {
            not: null
          },
        },
        select: {
          id: true
        },
      });
      if (!account) return false;

      const now = new Date();
      const claimed = await tx.verification.updateMany({
        where: {
          id: reset.id,
          usedAt: null,
          expiresAt: {
            gt: now
          }
        },
        data: {
          usedAt: now
        },
      });
      if (claimed.count !== 1) return false;

      await updatePasswordAndRevokeSessions(
        tx,
        userId,
        account.id,
        passwordHash,
        now,
      );
      return true;
    });
  },

  changePassword: async (data: {
    userId: string;
    sessionTokenHash: string;
    accountId: string;
    currentPasswordHash: string;
    newPasswordHash: string;
  }) => {
    return prisma.$transaction(async (tx) => {
      if (!(await lockActiveUser(tx, data.userId))) return false;

      const now = new Date();
      const session = await tx.session.findFirst({
        where: {
          userId: data.userId,
          tokenHash: data.sessionTokenHash,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (!session) return false;

      const account = await tx.account.findFirst({
        where: {
          id: data.accountId,
          userId: data.userId,
          passwordHash: data.currentPasswordHash,
        },
        select: { id: true },
      });
      if (!account) return false;

      await updatePasswordAndRevokeSessions(
        tx,
        data.userId,
        account.id,
        data.newPasswordHash,
        now,
        session.id,
      );
      return true;
    });
  },
};
