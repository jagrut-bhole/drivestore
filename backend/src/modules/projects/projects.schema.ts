import { z } from "zod";

export const projectParams = z.object({ projectId: z.uuid() });
export const driveParams = projectParams.extend({ driveAccountId: z.uuid() });
export const projectName = z.object({ name: z.string().trim().min(1).max(100) });
export const deleteProjectInput = z.object({
  confirmName: z.string().min(1).max(100),
  deleteDriveFiles: z.boolean().default(false),
});
export const attachDriveInput = z.object({ driveAccountId: z.uuid() });
