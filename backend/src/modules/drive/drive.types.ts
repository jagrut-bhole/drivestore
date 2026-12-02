import type {
  driveCallbackSchema,
  driveDetailsUpsertSchema,
  driveIdParamsSchema,
} from "./drive.schema";
import type { z } from "zod";

export type DriveCallbackInput = z.infer<typeof driveCallbackSchema>;
export type DriveDetailsUpsertInput = z.infer<typeof driveDetailsUpsertSchema>;
export type DriveIdParams = z.infer<typeof driveIdParamsSchema>;
