import fp from "fastify-plugin";
import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import { AppError } from "@/common/errors/AppError";

const rateLimitPlugin = fp(
  async (app: FastifyInstance) => {
    await app.register(rateLimit, {
      global: false,

      max: 5,
      timeWindow: "1 minute",

      errorResponseBuilder: (_request, context) =>
        new AppError(
          "Too many requests. Please try again later.",
          context.statusCode,
          "RATE_LIMITED",
        ),
    });
  },
  {
    name: "rate-limit-plugin",
  },
);

export default rateLimitPlugin;
