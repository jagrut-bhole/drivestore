import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

    PORT: z.coerce.number().default(6969),

    DATABASE_URL: z.string(),

    JWT_SECRET: z.string().min(32),

    CLIENT_URL: z.string(),

    RESEND_API_KEY: z.string(),

    RESEND_FROM_EMAIL: z.string(),

    G_DRIVE_CLIENT_ID: z.string(),

    G_DRIVE_CLIENT_SECRET: z.string(),

    G_DRIVE_REDIRECT_URI: z.string(),
    MAX_DRIVE_ACCOUNTS: z.coerce.number().int().positive().default(1),
    DEFAULT_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(Number.MAX_SAFE_INTEGER)
      .default(104_857_600),
    MAX_UPLOAD_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(Number.MAX_SAFE_INTEGER)
      .default(1_073_741_824),

    G_DRIVE_OAUTH_STATE_SECRET: z.string(),

    TOKEN_ENC_KEY: z.string(),
  })
  .refine((config) => config.DEFAULT_UPLOAD_BYTES <= config.MAX_UPLOAD_BYTES, {
    path: ["DEFAULT_UPLOAD_BYTES"],
    message: "DEFAULT_UPLOAD_BYTES cannot exceed MAX_UPLOAD_BYTES",
  });

export const env = envSchema.parse(process.env);
