import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { projectWhere } from "../projects.repository";
import type { CreateKeyData, KeyUpdateInput } from "./keys.types";

const keySelect = {
  id: true,
  projectId: true,
  name: true,
  keyPrefix: true,
  permissions: true,
  isActive: true,
  lastUsedAt: true,
  revokedAt: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ApiKeysSelect;

export const projectKeyRepository = {
  listProjectKeys: async (userId: string, projectId: string) => {
    return prisma.project.findFirst({
      where: projectWhere(userId, projectId),
      select: { apiKeys: { select: keySelect, orderBy: { createdAt: "desc" } } },
    });
  },

  listUserKeys: async (userId: string) => {
    return prisma.apiKeys.findMany({
      where: { project: { userId } },
      select: { ...keySelect, project: { select: { id: true, name: true, deletedAt: true } } },
      orderBy: { createdAt: "desc" },
    });
  },

  findOwnedKey: async (userId: string, projectId: string, keyId: string) => {
    return prisma.apiKeys.findFirst({
      where: { id: keyId, project: projectWhere(userId, projectId) },
      select: keySelect,
    });
  },

  findKey: async (tx: Prisma.TransactionClient, projectId: string, keyId: string) => {
    return tx.apiKeys.findFirst({ where: { id: keyId, projectId }, select: keySelect });
  },

  countCurrentKeys: async (tx: Prisma.TransactionClient, projectId: string, now: Date) => {
    return tx.apiKeys.count({
      where: { projectId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    });
  },

  createKey: async (tx: Prisma.TransactionClient, data: CreateKeyData) => {
    return tx.apiKeys.create({ data, select: keySelect });
  },

  updateKey: async (tx: Prisma.TransactionClient, keyId: string, data: KeyUpdateInput) => {
    return tx.apiKeys.update({ where: { id: keyId }, data });
  },

  revokeKey: async (tx: Prisma.TransactionClient, keyId: string, revokedAt: Date) => {
    return tx.apiKeys.update({ where: { id: keyId }, data: { revokedAt, isActive: false } });
  },

  countRequestsByKey: async (keyIds: string[], since: Date) => {
    return prisma.usageHourly.groupBy({
      by: ["keyId"],
      where: { keyId: { in: keyIds }, hour: { gte: since } },
      _sum: { requests: true },
    });
  },

  findHourlyUsage: async (projectId: string, keyId: string, since: Date) => {
    return prisma.usageHourly.findMany({
      where: { projectId, keyId, hour: { gte: since } },
      orderBy: { hour: "asc" },
    });
  },
};
