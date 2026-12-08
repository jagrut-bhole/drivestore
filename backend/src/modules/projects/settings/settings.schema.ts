import { z } from "zod";
import { env } from "@/config/env";
import { normalizeOrigin } from "./settings.policy";

const byteCount = z
  .union([
    z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    z.string().regex(/^(0|[1-9][0-9]{0,18})$/),
  ])
  .transform((value) => BigInt(value))
  .refine((value) => value <= 9_223_372_036_854_775_807n);

const allowedOrigin = z
  .string()
  .max(2048)
  .transform((value, ctx) => {
    if (value.trim() === "*") return "*";
    const origin = normalizeOrigin(value);
    if (origin) return origin;
    ctx.addIssue({
      code: "custom",
      message: "Enter an exact HTTPS origin or a localhost HTTP origin",
    });
    return z.NEVER;
  });

export const updateProjectSettingsInput = z
  .strictObject({
    allowedOrigins: z
      .array(allowedOrigin)
      .max(20)
      .transform((origins) => [...new Set(origins)])
      .optional(),
    confirmAllowAnyOrigin: z.boolean().optional(),
    maxUploadBytes: byteCount
      .refine((value) => value > 0n && value <= BigInt(env.MAX_UPLOAD_BYTES), "Invalid upload cap")
      .nullable()
      .optional(),
    description: z.string().max(2000).nullable().optional(),
    allowedContentTypes: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .max(127)
          .regex(/^[a-z0-9!#$%&'+.^_`|~-]+\/(?:[a-z0-9!#$%&'+.^_`|~-]+|\*)$/),
      )
      .max(50)
      .transform((types) => [...new Set(types)])
      .optional(),
    allowOverwrite: z.boolean().optional(),
    storageLimitBytes: byteCount.nullable().optional(),
    rateLimitPerMinute: z.number().int().positive().max(2_147_483_647).nullable().optional(),
  })
  .superRefine(({ confirmAllowAnyOrigin, ...settings }, ctx) => {
    if (!Object.keys(settings).length) {
      ctx.addIssue({ code: "custom", message: "Provide at least one setting" });
    }
    if (
      settings.allowedOrigins?.includes("*") &&
      (confirmAllowAnyOrigin !== true || settings.allowedOrigins.length !== 1)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["allowedOrigins"],
        message: 'Use ["*"] with confirmAllowAnyOrigin: true to allow any origin',
      });
    }
  });

export const statsQuery = z.object({
  range: z.enum(["24h", "7d", "30d"]).default("24h"),
});
