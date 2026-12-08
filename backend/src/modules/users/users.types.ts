import type { z } from "zod";
import type { updateEmailSchema, passwordCheckSchema, updateProfileSchema } from "./users.schema";

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export type UpdateEmailInput = z.infer<typeof updateEmailSchema>;

export type PasswordCheckInput = z.infer<typeof passwordCheckSchema>;
