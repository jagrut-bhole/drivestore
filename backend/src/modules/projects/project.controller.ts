import type { FastifyReply, FastifyRequest } from "fastify";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";
import { validateData } from "@/common/utils/validateData";
import { projectService } from "./projects.service";
import { createKeyInput, keyParams, updateKeyInput } from "./keys/keys.schema";
import { projectKeyService } from "./keys/keys.service";
import { statsQuery, updateProjectSettingsInput } from "./settings/settings.schema";
import { projectSettingsService } from "./settings/settings.service";
import {
  attachDriveInput,
  deleteProjectInput,
  driveParams,
  projectName,
  projectParams,
} from "./projects.schema";

export const projectController = {
  list: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const result = await projectService.list(userId);
    return sendSuccess(reply, 200, "Projects fetched", result);
  },

  create: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const body = validateData(projectName, request.body, reply);
    if (!body) return;

    const result = await projectService.create(userId, body.name);
    return sendSuccess(reply, 201, "Project created", result);
  },

  detail: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const result = await projectService.detail(userId, params.projectId);
    return sendSuccess(reply, 200, "Project fetched", result);
  },

  rename: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const body = validateData(projectName, request.body, reply);
    if (!body) return;

    const result = await projectService.rename(userId, params.projectId, body.name);
    return sendSuccess(reply, 200, "Project updated", result);
  },

  delete: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const body = validateData(deleteProjectInput, request.body, reply);
    if (!body) return;

    const result = await projectService.delete(
      userId,
      params.projectId,
      body.confirmName,
      body.deleteDriveFiles,
      (message) => request.log.error(message),
    );
    return sendSuccess(reply, 200, "Project deleted", result);
  },

  attach: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const body = validateData(attachDriveInput, request.body, reply);
    if (!body) return;

    const result = await projectService.attach(
      userId,
      params.projectId,
      body.driveAccountId,
      (message) => request.log.error(message),
    );
    return sendSuccess(reply, 200, "Drive attached", result);
  },

  getDrive: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const result = await projectService.getDrive(userId, params.projectId);
    return sendSuccess(reply, 200, "Project Drive fetched", result);
  },

  detach: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(driveParams, request.params, reply);
    if (!params) return;

    const result = await projectService.detach(userId, params.projectId, params.driveAccountId);
    return sendSuccess(reply, 200, "Drive detached", result);
  },

  checkDrive: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const result = await projectService.checkDrive(userId, params.projectId);
    return sendSuccess(reply, 200, "Project Drive checked", result);
  },

  keyOverview: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const result = await projectKeyService.overview(userId);
    return sendSuccess(reply, 200, "API keys fetched", result);
  },

  listKeys: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const result = await projectKeyService.list(userId, params.projectId);
    return sendSuccess(reply, 200, "Project API keys fetched", result);
  },

  createKey: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const body = validateData(createKeyInput, request.body, reply);
    if (!body) return;

    reply.header("Cache-Control", "no-store");

    const result = await projectKeyService.create(userId, params.projectId, body);
    return sendSuccess(reply, 201, "API key created", result);
  },

  keyDetail: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(keyParams, request.params, reply);
    if (!params) return;

    const result = await projectKeyService.detail(userId, params.projectId, params.keyId);
    return sendSuccess(reply, 200, "API key fetched", result);
  },

  updateKey: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(keyParams, request.params, reply);
    if (!params) return;

    const body = validateData(updateKeyInput, request.body, reply);
    if (!body) return;

    const result = await projectKeyService.update(userId, params.projectId, params.keyId, body);
    return sendSuccess(reply, 200, "API key updated", result);
  },

  rotateKey: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(keyParams, request.params, reply);
    if (!params) return;

    reply.header("Cache-Control", "no-store");

    const result = await projectKeyService.rotate(userId, params.projectId, params.keyId);
    return sendSuccess(reply, 201, "API key rotated", result);
  },

  revokeKey: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(keyParams, request.params, reply);
    if (!params) return;

    const result = await projectKeyService.revoke(userId, params.projectId, params.keyId);
    return sendSuccess(reply, 200, "API key revoked", result);
  },

  getSettings: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const result = await projectSettingsService.getSettings(userId, params.projectId);
    return sendSuccess(reply, 200, "Project settings fetched", result);
  },

  updateSettings: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const body = validateData(updateProjectSettingsInput, request.body, reply);
    if (!body) return;

    const result = await projectSettingsService.updateSettings(userId, params.projectId, body);
    return sendSuccess(reply, 200, "Project settings updated", result);
  },

  getStats: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(projectParams, request.params, reply);
    if (!params) return;

    const query = validateData(statsQuery, request.query, reply);
    if (!query) return;

    const result = await projectSettingsService.getStats(userId, params.projectId, query.range);
    return sendSuccess(reply, 200, "Project stats fetched", result);
  },

  getKeyStats: async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = request.auth?.id;
    if (!userId) return sendError(reply, 401, "Unauthorized");

    const params = validateData(keyParams, request.params, reply);
    if (!params) return;

    const query = validateData(statsQuery, request.query, reply);
    if (!query) return;

    const result = await projectSettingsService.getStats(
      userId,
      params.projectId,
      query.range,
      params.keyId,
    );
    return sendSuccess(reply, 200, "API key stats fetched", result);
  },
};
