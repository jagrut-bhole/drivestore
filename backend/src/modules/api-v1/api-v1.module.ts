import type { FastifyInstance } from "fastify";

import projectRoutes from "../projects/projects.routes";
import { projectController } from "../projects/project.controller";
import { authenticate } from "@/middleware/authenticate";
import { authModule } from "../auth/auth.module";
import { driveModule } from "../drive/drive.module";
import { healthModule } from "../health/health.module";
import { userModule } from "../users/user.module";

export async function apiV1Module(app: FastifyInstance) {
  await app.register(authModule, {
    prefix: "/auth",
  });

  await app.register(healthModule, {
    prefix: "/health",
  });

  await app.register(userModule, {
    prefix: "/users",
  });

  await app.register(projectRoutes, { prefix: "/projects" });
  app.get(
    "/api-keys",
    {
      preHandler: [authenticate],
      schema: { tags: ["API_KEYS"], summary: "List API keys across projects" },
    },
    projectController.keyOverview,
  );

  await app.register(driveModule, {
    prefix: "/drive",
  });
}
