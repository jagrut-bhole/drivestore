import type { FastifyReply, FastifyRequest } from "fastify";
import { checkReadiness } from "./health.service";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";

export async function getLiveness(
  _request: FastifyRequest,
  reply: FastifyReply,
) {
  const data = {
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  };
  return sendSuccess(reply, 200, "Healthy!!", data);
}

export async function getReadiness(
  _request: FastifyRequest,
  reply: FastifyReply,
) {
  const health = await checkReadiness();

  const isHealthy = health.status === "healthy";

  if (!isHealthy) {
    return sendError(
      reply,
      503,
      "There seems to be a problem with the server!",
    );
  }

  return sendSuccess(reply, 200, "Healthy server!", health);
}

export async function getHealth(_request: FastifyRequest, reply: FastifyReply) {
  const health = await checkReadiness();

  const isHealthy = health.status === "healthy";

  return sendSuccess(
    reply,
    isHealthy ? 200 : 503,
    isHealthy ? "Healthy" : "UnHealthy",
    health,
  );
}
