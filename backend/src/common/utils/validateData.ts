import type { z } from "zod";
import type { FastifyReply } from "fastify";
import { sendValidationError } from "./responseHandler";
import { ERROR_CODES } from "../errors/errorCode";

export function validateData<T extends z.ZodType>(
  schema: T,
  data: unknown,
  reply: FastifyReply,
): z.infer<T> | null {
  const validation = schema.safeParse(data);

  if (!validation.success) {
    sendValidationError(reply, validation.error, ERROR_CODES.VALIDATION_ERROR);

    return null;
  }

  return validation.data;
}
