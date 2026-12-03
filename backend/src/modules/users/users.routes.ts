import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import {
  deleteUser,
  getMe,
  updateBasicDetail,
  updateEmail,
  updatePassword,
} from "./users.controller";
import { authenticate } from "@/middleware/authenticate";

const userRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  (app.get(
    "/me",
    {
      preHandler: [authenticate],
    },
    getMe,
  ),
    app.patch(
      "/update/email",
      {
        preHandler: [authenticate],
      },
      updateEmail,
    ),
    app.patch(
      "/update/basic-detail",
      {
        preHandler: [authenticate],
      },
      updateBasicDetail,
    ),
    app.patch(
      "/update/password",
      {
        preHandler: [authenticate],
      },
      updatePassword,
    ),
    app.delete(
      "/me",
      {
        preHandler: [authenticate],
      },
      deleteUser,
    ));
};

export default userRoutes;
