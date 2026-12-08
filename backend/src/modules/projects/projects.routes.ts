import type { FastifyPluginAsync } from "fastify";
import { authenticate } from "@/middleware/authenticate";
import { projectController as controller } from "./project.controller";

const projectRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", authenticate);
  const project = { schema: { tags: ["PROJECTS"] } };
  const drive = { schema: { tags: ["PROJECT_DRIVE"] } };
  const key = { schema: { tags: ["API_KEYS"] } };

  app.get("/", project, controller.list);
  app.post("/", project, controller.create);
  app.get("/:projectId", project, controller.detail);
  app.patch("/:projectId", project, controller.rename);
  app.delete("/:projectId", project, controller.delete);
  app.get("/:projectId/settings", project, controller.getSettings);
  app.patch("/:projectId/settings", project, controller.updateSettings);
  app.get("/:projectId/stats", project, controller.getStats);
  app.put("/:projectId/drive", drive, controller.attach);
  app.get("/:projectId/drive", drive, controller.getDrive);
  app.delete("/:projectId/drive/:driveAccountId", drive, controller.detach);
  app.post("/:projectId/drive/check", drive, controller.checkDrive);
  app.post("/:projectId/api-keys", key, controller.createKey);
  app.get("/:projectId/api-keys", key, controller.listKeys);
  app.get("/:projectId/api-keys/:keyId", key, controller.keyDetail);
  app.get("/:projectId/api-keys/:keyId/stats", key, controller.getKeyStats);
  app.patch("/:projectId/api-keys/:keyId", key, controller.updateKey);
  app.post("/:projectId/api-keys/:keyId/rotate", key, controller.rotateKey);
  app.delete("/:projectId/api-keys/:keyId", key, controller.revokeKey);
};

export default projectRoutes;
