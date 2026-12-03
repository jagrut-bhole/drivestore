import cors from "@fastify/cors";
import type { FastifyInstance } from "fastify";
import { env } from "@/config/env";

export async function corsPlugin(app: FastifyInstance) {
  await app.register(cors, {
    origin: [env.CLIENT_URL],
    credentials: true,
    maxAge: 600,
    exposedHeaders: ["Content-Length"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Cookie",
      "x-requested-with",
    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
}
