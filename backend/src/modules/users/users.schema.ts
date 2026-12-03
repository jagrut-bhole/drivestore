import { z } from "zod";
import { EMAIL_REGEX } from "../auth/auth.constants";

export const updateProfileSchema = z
  .object({
    name: z.string().min(2).max(100).trim().optional(),

    email: z.string().regex(EMAIL_REGEX).toLowerCase().trim().optional(),

    phone: z.string().min(10).max(15).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required!!",
  });

export const updateEmailSchema = z.object({
  email: z.string().regex(EMAIL_REGEX).toLowerCase().trim(),

  password: z
    .string()
    .min(2, "Password must contain at least 12 characters")
    .max(100, "Password cannot exceed 128 characters"),
});

export const passwordCheckSchema = z.object({
  password: z
    .string()
    .min(2, "Password must contain at least 12 characters")
    .max(100, "Password cannot exceed 128 characters"),
});
