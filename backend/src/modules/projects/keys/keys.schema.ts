import { z } from "zod";
import { ApiKeyPermission } from "@/generated/prisma/enums";
import { projectParams } from "../projects.schema";

export const keyParams = projectParams.extend({ keyId: z.uuid() });

export const createKeyInput = z.object({
  name: z.string().trim().min(1).max(100),
  permissions: z
    .array(z.enum(ApiKeyPermission))
    .min(1)
    .max(3)
    .transform((permissions) => [...new Set(permissions)]),
  expiresAt: z.iso
    .datetime({ offset: true })
    .refine((value) => Date.parse(value) > Date.now(), "Expiration must be in the future")
    .transform((value) => new Date(value).toISOString())
    .optional(),
});
export const updateKeyInput = createKeyInput
  .partial()
  .extend({
    expiresAt: createKeyInput.shape.expiresAt.nullable(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Provide at least one setting");
