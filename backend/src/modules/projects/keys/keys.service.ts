import { ConflictError, NotFoundError } from "@/common/errors";
import { API_KEY_CONFIG } from "../../apiKey/apiKey.constants";
import { generateApiKey } from "../../apiKey/apiKey.helper";
import { projectRepository } from "../projects.repository";
import { projectKeyRepository } from "./keys.repository";
import type { KeyCreateInput, KeyStatusData, KeyUpdateInput } from "./keys.types";

const cutoff = (hours: number) => {
  const hourMs = 3_600_000;
  return new Date((Math.floor(Date.now() / hourMs) - hours + 1) * hourMs);
};

const keyView = <T extends KeyStatusData>(key: T, requests24h: number) => {
  let status = key.isActive ? "ACTIVE" : "PAUSED";
  if (key.expiresAt && key.expiresAt <= new Date()) status = "EXPIRED";
  if (key.revokedAt) status = "REVOKED";
  return { ...key, status, requests24h };
};

const withRecentRequests = async <T extends KeyStatusData>(keys: T[]) => {
  if (!keys.length) return [];
  const usage = await projectKeyRepository.countRequestsByKey(
    keys.map((key) => key.id),
    cutoff(24),
  );
  const counts = new Map(usage.map((row) => [row.keyId, row._sum.requests ?? 0]));
  return keys.map((key) => keyView(key, counts.get(key.id) ?? 0));
};

const requireMutable = <T extends KeyStatusData>(key: T | null) => {
  if (!key) throw new NotFoundError("API key not found");
  if (key.revokedAt) throw new ConflictError("This API key has been permanently revoked");
  return key;
};

const assertBelowKeyLimit = (count: number) => {
  if (count >= API_KEY_CONFIG.MAX_KEYS_PER_PROJECT) {
    throw new ConflictError("Maximum API keys per project reached");
  }
};

export const projectKeyService = {
  list: async (userId: string, projectId: string) => {
    const project = await projectKeyRepository.listProjectKeys(userId, projectId);
    if (!project) throw new NotFoundError("Project not found");
    return withRecentRequests(project.apiKeys);
  },

  overview: async (userId: string) => {
    const keys = await projectKeyRepository.listUserKeys(userId);
    return withRecentRequests(keys);
  },

  create: async (userId: string, projectId: string, settings: KeyCreateInput) => {
    return projectRepository.withLock(userId, projectId, async (tx) => {
      const count = await projectKeyRepository.countCurrentKeys(tx, projectId, new Date());
      assertBelowKeyLimit(count);

      const { key, keyPrefix, keyHash } = generateApiKey();
      const record = await projectKeyRepository.createKey(tx, {
        ...settings,
        projectId,
        keyPrefix,
        keyHash,
      });
      return { ...keyView(record, 0), key };
    });
  },

  detail: async (userId: string, projectId: string, keyId: string) => {
    const key = await projectKeyRepository.findOwnedKey(userId, projectId, keyId);
    if (!key) throw new NotFoundError("API key not found");

    const usage = await projectKeyRepository.findHourlyUsage(projectId, keyId, cutoff(168));
    const since = cutoff(24);
    const requests24h = usage.reduce(
      (total, row) => total + (row.hour >= since ? row.requests : 0),
      0,
    );
    return {
      ...keyView(key, requests24h),
      usage: usage.map((row) => ({
        ...row,
        bytesIn: row.bytesIn.toString(),
        bytesOut: row.bytesOut.toString(),
      })),
    };
  },

  update: async (userId: string, projectId: string, keyId: string, settings: KeyUpdateInput) => {
    await projectRepository.withLock(userId, projectId, async (tx) => {
      const key = requireMutable(await projectKeyRepository.findKey(tx, projectId, keyId));
      const now = new Date();
      if (settings.expiresAt !== undefined && key.expiresAt && key.expiresAt <= now) {
        const count = await projectKeyRepository.countCurrentKeys(tx, projectId, now);
        assertBelowKeyLimit(count);
      }
      await projectKeyRepository.updateKey(tx, keyId, settings);
    });
    return projectKeyService.detail(userId, projectId, keyId);
  },

  rotate: async (userId: string, projectId: string, keyId: string) => {
    return projectRepository.withLock(userId, projectId, async (tx) => {
      const previous = requireMutable(await projectKeyRepository.findKey(tx, projectId, keyId));
      await projectKeyRepository.revokeKey(tx, keyId, new Date());

      const { key, keyPrefix, keyHash } = generateApiKey();
      const record = await projectKeyRepository.createKey(tx, {
        projectId,
        name: previous.name,
        permissions: previous.permissions,
        expiresAt: previous.expiresAt,
        isActive: previous.isActive,
        keyPrefix,
        keyHash,
      });
      return { ...keyView(record, 0), key };
    });
  },

  revoke: async (userId: string, projectId: string, keyId: string) => {
    return projectRepository.withLock(userId, projectId, async (tx) => {
      const key = await projectKeyRepository.findKey(tx, projectId, keyId);
      if (!key) throw new NotFoundError("API key not found");
      if (!key.revokedAt) await projectKeyRepository.revokeKey(tx, keyId, new Date());
      return { revoked: true };
    });
  },
};
