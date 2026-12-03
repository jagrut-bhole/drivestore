import type { FastifyRequest, FastifyReply } from "fastify";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";
import { userService } from "./users.service";
import { validateData } from "@/common/utils/validateData";
import {
  updateProfileSchema,
  updateEmailSchema,
  passwordCheckSchema,
} from "./users.schema";
import { AppError } from "@/common/errors/AppError";

export async function getMe(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 400, "UserID not found!!");
  }

  try {
    const result = await userService.getUserDetails(userId);

    return sendSuccess(
      reply,
      200,
      "UserProfile Fetched successfully!!",
      result,
    );
  } catch (error: unknown) {
    request.log.error(error);
  }
}

export async function updateBasicDetail(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 400, "UserId not found!!");
  }

  const parsed = validateData(updateProfileSchema, request.body, reply);

  if (!parsed) return;

  try {
    const user = await userService.updateName(userId, parsed);

    return sendSuccess(reply, 200, "Profile Updated successfully!!", {
      user,
    });
  } catch (error) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }

  return sendError(reply, 500, "Something went wrong!!");
}

export async function updateEmail(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized!!");
  }

  const parsed = validateData(updateEmailSchema, request.body, reply);

  if (!parsed) return;

  try {
    const result = await userService.updateEmail(userId, parsed);

    if (!result) return;

    return sendSuccess(
      reply,
      202,
      "Email change request accepted but pending verification",
    );
  } catch (error: unknown) {
    request.log.error(error);
    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
  return sendError(reply, 500, "Something went wrong!!");
}

export async function updatePassword(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized!!");
  }

  const parsed = validateData(passwordCheckSchema, request.body, reply);

  if (!parsed) return;

  try {
    const result = await userService.updatePassword(userId, parsed);

    if (!result) return;

    return sendSuccess(reply, 200, "Password changed successfully!!");
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
  return sendError(reply, 500, "Something went wrong!!");
}

export async function deleteUser(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized!!");
  }

  const parsed = validateData(passwordCheckSchema, request.body, reply);

  if (!parsed) return;

  try {
    const result = await userService.deleteAccount(userId, parsed);

    if (!result) return;

    return sendSuccess(reply, 204, "Account Deleted Successfully!!");
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
  return sendError(reply, 500, "Something went wrong!!");
}
