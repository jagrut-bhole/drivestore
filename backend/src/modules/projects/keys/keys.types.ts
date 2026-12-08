import type { z } from "zod";
import type { createKeyInput, updateKeyInput } from "./keys.schema";

export type KeyCreateInput = z.output<typeof createKeyInput>;
export type KeyUpdateInput = z.output<typeof updateKeyInput>;

export type CreateKeyData = Omit<KeyCreateInput, "expiresAt"> & {
  projectId: string;
  keyPrefix: string;
  keyHash: string;
  expiresAt?: string | Date | null;
  isActive?: boolean;
};

export interface KeyStatusData {
  id: string;
  revokedAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
}
