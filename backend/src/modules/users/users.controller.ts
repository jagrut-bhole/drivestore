import type { FastifyRequest, FastifyReply } from "fastify";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";
import { userService } from "./users.service";
import { validateData } from "@/common/utils/validateData";
import { updateProfileSchema, updateEmailSchema, passwordCheckSchema } from "./users.schema";
import { AppError } from "@/common/errors/AppError";
import { SESSION_COOKIE_NAME } from "@/common/constants/auth.constants";
import { hashToken } from "@/common/utils/crypto";

export async function getMe(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 400, "UserID not found!!");
  }

  try {
    const result = await userService.getUserDetails(userId);

    return sendSuccess(reply, 200, "UserProfile Fetched successfully!!", result);
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function updateBasicDetail(request: FastifyRequest, reply: FastifyReply) {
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
}

export async function updateEmail(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized!!");
  }

  const parsed = validateData(updateEmailSchema, request.body, reply);

  if (!parsed) return;

  try {
    const result = await userService.updateEmail(userId, parsed);

    if (!result) return;

    return sendSuccess(reply, 202, "Email change request accepted but pending verification");
  } catch (error: unknown) {
    request.log.error(error);
    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function deleteUser(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized!!");
  }

  const parsed = validateData(passwordCheckSchema, request.body, reply);

  if (!parsed) return;

  try {
    await userService.deleteAccount(userId, parsed);

    return sendSuccess(reply, 204, "Account Deleted Successfully!!");
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function activeSession(request: FastifyRequest, reply: FastifyReply) {
  const token = request.cookies[SESSION_COOKIE_NAME];

  if (token) {
    const tokenHash = hashToken(token);

    const session = await userService.activeSessions(tokenHash);

    return sendSuccess(
      reply,
      200,
      session.length ? "Session fetched successfully!!" : "No sessions found!!",
    );
  } else {
    return sendError(reply, 401, "Unauthorized!!");
  }
}

export async function revokedSession(request: FastifyRequest, reply: FastifyReply) {
  const tokenHash = request.cookies[SESSION_COOKIE_NAME];

  const ipAddress = request.ip;

  if (tokenHash) {
    const result = await userService.deleteSingleSession(tokenHash);

    if (result.ipAddress === ipAddress) {
      return sendError(reply, 400, "Cannot Revoked Active Session!!");
    }

    return sendSuccess(reply, 200, "Session Deleted Successfully");
  }
}
