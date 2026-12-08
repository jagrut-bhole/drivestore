import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import {
  changePasswordController,
  forgotPasswordController,
  resetPasswordController,
  loginController,
  logoutAllController,
  logoutController,
  registerController,
  resendVerificationController,
  verifyEmailController,
} from "./auth.controller";
import { successResponse, errorResponse } from "@/common/schemas/response.schema";
import { authenticate } from "@/middleware/authenticate";
import { userSchema, sessionSchema } from "./auth.schema";

const authRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.post(
    "/forgot-password",
    {
      config: { rateLimit: { max: 5, timeWindow: "15 minutes" } },
      schema: { tags: ["AUTH"], summary: "Request a password reset link" },
    },
    forgotPasswordController,
  );

  app.post(
    "/reset-password",
    {
      config: { rateLimit: { max: 10, timeWindow: "15 minutes" } },
      schema: { tags: ["AUTH"], summary: "Reset a password and revoke all sessions" },
    },
    resetPasswordController,
  );

  app.post(
    "/change-password",
    {
      preHandler: [authenticate],
      config: { rateLimit: { max: 5, timeWindow: "15 minutes" } },
      schema: { tags: ["AUTH"], summary: "Change a password and revoke other sessions" },
    },
    changePasswordController,
  );

  app.post(
    "/register",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
      schema: {
        tags: ["AUTH"],
        summary: "Register a new user",
        description: "Create a new user account",

        response: {
          201: successResponse({
            type: "object",
            properties: {
              user: userSchema,
              avatarSeed: { type: "string" },
              avatarUrl: { type: "string" },
            },
            required: ["user", "avatarSeed", "avatarUrl"],
          }),

          400: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),

          500: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),
        },
      },
    },
    registerController,
  );

  app.post(
    "/verify-email",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 minute",
        },
      },
      schema: {
        tags: ["AUTH"],
        summary: "Verify your email and start a session",
      },
    },
    verifyEmailController,
  );

  app.post(
    "/resend-verification",
    {
      config: {
        rateLimit: {
          max: 3,
          timeWindow: "15 minutes",
        },
      },
      schema: {
        tags: ["AUTH"],
        summary: "Request a new email verification link",
      },
    },
    resendVerificationController,
  );

  app.post(
    "/login",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
      schema: {
        tags: ["AUTH"],
        summary: "Login a existing user",
        description: "Signin a user account",

        response: {
          200: successResponse({
            type: "object",
            properties: {
              user: userSchema,
              session: sessionSchema,
            },
            required: ["user", "session"],
          }),

          400: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),

          500: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),
        },
      },
    },
    loginController,
  );

  app.post(
    "/logout",
    {
      schema: {
        tags: ["AUTH"],
        summary: "Logout an account",
        description: "Clearing an sinle session",

        response: {
          200: successResponse({
            type: "object",
            properties: {},
          }),

          400: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),

          500: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),
        },
      },
    },
    logoutController,
  );

  app.post(
    "/logout/all",
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
      schema: {
        tags: ["AUTH"],
        summary: "Logout an account",
        description: "Clearing an sinle session",

        response: {
          200: successResponse({
            type: "object",
            properties: {},
          }),

          400: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),

          500: errorResponse({
            $ref: "commonSwaggerSchemas#/ErrorDetails",
          }),
        },
      },
    },
    logoutAllController,
  );
};

export default authRoutes;
