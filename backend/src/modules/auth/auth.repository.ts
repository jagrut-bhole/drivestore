import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { CreateUserData, VerificationData } from "./auth.types";

const verificationType = "EMAIL_VERIFICATION";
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
  await tx.$queryRaw`SELECT id FROM "users" WHERE email = ${email} FOR UPDATE`;
  return tx.user.findUnique({
    where: { email },
    select: verificationUserSelect,
  });
}

export const authRepositery = {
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
          usedAt: null 
        },
        data: { 
          expiresAt: now 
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
            gt: now 
          } 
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
};
