import type { FastifyRequest, FastifyReply } from "fastify";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";
import { validateData } from "@/common/utils/validateData";
import type { CreateApiKeyInput } from "./apiKey.types";
import { createApiKeySchema, updateApiSchema } from "./apiKey.schema";
import { apiKeyService } from "./apiKey.service";
import type { RouteParamsType } from "@/types/api.types";
import { AppError } from "@/common/errors";

export async function createApiKey(
  request: FastifyRequest<{
    Body: CreateApiKeyInput;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const data = validateData(createApiKeySchema, request.body, reply);

  if (!data) return;

  try {
    const result = await apiKeyService.createApiKey(userId, data);

    return sendSuccess(
      reply,
      201,
      "Api Key created successfully!!",
      result,
    );
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function getApiKey(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  try {
    const result = await apiKeyService.getAllApiKey(userId);

    if (!result) return;

    return sendSuccess(
      reply,
      200,
      result.length ? "API keys fetched successfully!!" : "No API Keys found!!",
      result,
    );
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function rotateKey(
  request: FastifyRequest<{
    Params: RouteParamsType;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 404, "USER_ID missing!!");
  }

  const { id } = request.params;

  if (!id) {
    return sendError(reply, 404, "API_ID missing!!");
  }

  try {
    const result = await apiKeyService.rotateApiKey(userId, id);

    if (!result) return;

    return sendSuccess(
      reply,
      200,
      "API Key revoked successfully!!",
      result,
    );
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function deleteAPIKey(
  request: FastifyRequest<{
    Params: RouteParamsType;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const { id } = request.params;

  if (!id) {
    return sendError(reply, 404, "API_ID missing!!");
  }

  try {
    await apiKeyService.deleteApiKey(userId, id);

    return sendSuccess(
      reply,
      204,
      "API Key deleted successfully!!",
    );
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function getDetailedApiKeyInfo(
  request: FastifyRequest<{
    Params: RouteParamsType;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const { id } = request.params;

  if (!id) {
    return sendError(reply, 404, "API_ID missing");
  }

  try {
    const result = await apiKeyService.getDetailedApiInfo(userId, id);

    return sendSuccess(
      reply,
      200,
      "API Key information fetched successfully!!",
      result,
    );
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}

export async function updateApiKeySetting(
  request: FastifyRequest<{
    Params: RouteParamsType;
  }>,
  reply: FastifyReply,
) {
  const userId = request.auth?.id;

  if (!userId) {
    return sendError(reply, 401, "Unauthorized");
  }

  const { id } = request.params;

  const data = validateData(updateApiSchema, request.body, reply);

  if (!data) return;

  try {
    const result = await apiKeyService.updateApiKey(userId, id, data);

    request.log.info({ apiKeyId: id }, "API key settings updated");

    return sendSuccess(
      reply,
      200,
      "API KEY setting updated successfully!!",
      result,
    );
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
  }
}
