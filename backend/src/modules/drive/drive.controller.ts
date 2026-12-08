import type { FastifyReply, FastifyRequest } from "fastify";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";
import { validateData } from "@/common/utils/validateData";
import { driveService } from "./drive.service";
import type { DriveCallbackInput, DriveIdParams } from "./drive.types";
import { driveCallbackSchema, driveConnectQuerySchema, driveIdParamsSchema } from "./drive.schema";
import { AppError } from "@/common/errors/AppError";
import { env } from "@/config/env";

export async function driveConnect(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const query = validateData(driveConnectQuerySchema, request.query, reply);
  if (!query) return;
  const url = await driveService.driveConnection(userId, query.reconnect);
  reply.header("Cache-Control", "no-store");
  return sendSuccess(reply, 200, "Authorization URL generated", { url });
}

export async function driveCallback(
  request: FastifyRequest<{
    Querystring: DriveCallbackInput & { error?: string };
  }>,
  reply: FastifyReply,
) {
  reply.header("Cache-Control", "no-store");
  reply.header("Referrer-Policy", "no-referrer");
  if (request.query.error) {
    return redirectDriveError(reply, "Google Drive permission was not granted");
  }

  const parsed = driveCallbackSchema.safeParse(request.query);
  if (!parsed.success) return redirectDriveError(reply, "Invalid Google Drive callback");

  try {
    await driveService.driveCallback(parsed.data);

    return reply.redirect(new URL("/dashboard?drive=connected", env.CLIENT_URL).toString());
  } catch (error) {
    if (error instanceof AppError) return redirectDriveError(reply, error.message);
    request.log.error("Google Drive OAuth callback failed");

    return redirectDriveError(reply, "Unable to connect Google Drive");
  }
}

function redirectDriveError(reply: FastifyReply, message: string) {
  const url = new URL("/dashboard", env.CLIENT_URL);
  url.searchParams.set("drive", "error");
  url.searchParams.set("message", message);
  return reply.redirect(url.toString());
}

export async function getDriveAccount(
  request: FastifyRequest<{
    Params: DriveIdParams;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const params = validateData(driveIdParamsSchema, request.params, reply);

  if (!params) return;

  try {
    const result = await driveService.getDriveAccount(userId, params.driveId);

    return sendSuccess(reply, 200, "Account Details fetched successfully", result);
  } catch (error) {
    request.log.error(error);

    if (error instanceof Error && error.message === "DRIVE_ACCOUNT_NOT_FOUND") {
      return sendError(reply, 404, "Drive Account no found");
    }
    throw error;
  }
}

export async function driveAccountDelete(
  request: FastifyRequest<{
    Params: DriveIdParams;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const params = validateData(driveIdParamsSchema, request.params, reply);

  if (!params) return;

  try {
    const result = await driveService.disconnectDriveAccount(userId, params.driveId);

    return sendSuccess(reply, 200, "Google Drive disconnected successfully", result);
  } catch (error: unknown) {
    console.error(error);
    if (error instanceof Error && error.message === "DRIVE_ACCOUNT_NOT_FOUND") {
      return sendError(reply, 404, "Drive account not found");
    }
    throw error;
  }
}
