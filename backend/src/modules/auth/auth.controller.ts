import type { FastifyRequest, FastifyReply } from "fastify";
import {
  loginInputSchema,
  changePasswordInput,
  forgotPasswordInput,
  resetPasswordInput,
  registerInputSchema,
  resendVerificationInputSchema,
  verifyEmailInputSchema,
} from "./auth.schema";
import { sendWelcomeEmail } from "@/lib/email/mailFunc";
import { sendError, sendSuccess } from "@/common/utils/responseHandler";
import { authService } from "./auth.service";
import { validateData } from "@/common/utils/validateData";
import { clearSessionCookie, setSessionCookie } from "@/common/utils/cookie";
import { AppError } from "@/common/errors/AppError";
import { SESSION_COOKIE_NAME } from "@/common/constants/auth.constants";
import { hashToken } from "@/common/utils/crypto";

export async function registerController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const body = request.body;

  const data = validateData(registerInputSchema, body, reply);

  if (!data) return;

  try {
    const result = await authService.registerUser(data);

    return sendSuccess(
      reply,
      201,
      "Account created. Check your inbox to verify your email.",
      {
        user: result.user,
        avatarSeed: result.avatarSeed,
        avatarUrl: `https://api.dicebear.com/11.x/glyphs/svg?seed=${result.avatarSeed}&flip=none&borderRadius=50&backgroundColorFill=linear`,
      },
    );
  } catch (error: unknown) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      return sendError(reply, 409, "An account with this email already exists");
    }
    throw error;
  }
}

export async function verifyEmailController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const data = validateData(verifyEmailInputSchema, request.body, reply);
  if (!data) return;

  const result = await authService.verifyEmail(data.token, {
    ipAddress: request.ip,
    userAgent: request.headers["user-agent"],
  });

  try {
    await sendWelcomeEmail(result.user.email, result.user.name);
  } catch {
    request.log.error(
      { userId: result.user.id },
      "Unable to send welcome email",
    );
  }

  setSessionCookie(reply, result.token);
  return sendSuccess(reply, 200, "Email verified successfully", {
    user: result.user,
    session: result.session,
  });
}

export async function resendVerificationController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const data = validateData(resendVerificationInputSchema, request.body, reply);
  if (!data) return;

  await authService.resendVerification(data.email);
  return sendSuccess(
    reply,
    200,
    "If your account needs verification, check your inbox for a link.",
  );
}

export async function loginController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const body = request.body;

  const data = validateData(loginInputSchema, body, reply);

  if (!data) return;

  try {
    const result = await authService.loginUser(data, {
      ipAddress: request.ip,
      userAgent: request.headers["user-agent"],
    });

    setSessionCookie(reply, result.token);

    return sendSuccess(reply, 200, "Login Successfull!!", {
      user: result.user,
      session: result.session,
    });
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
    throw error;
  }
}

export async function logoutController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const token = request.cookies[SESSION_COOKIE_NAME];

    if (token) {
      const tokenHash = hashToken(token);

      await authService.revokedCurrentSession(tokenHash);

      clearSessionCookie(reply);

      return sendSuccess(reply, 200, "Logged out successfull!!");
    }

    return sendError(reply, 401, "No active session found");
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
    throw error;
  }
}

export async function logoutAllController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const userId = request.auth?.id;

    if (!userId) {
      return sendError(reply, 401, "Invalid Access!!");
    }

    await authService.revokedAllSession(userId);

    clearSessionCookie(reply);

    return sendSuccess(reply, 200, "All devices logout successfully!!");
  } catch (error: unknown) {
    request.log.error(error);

    if (error instanceof AppError) {
      return sendError(reply, error.statusCode, error.message);
    }
    throw error;
  }
}

export async function forgotPasswordController(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const parsed = validateData(forgotPasswordInput, request.body, reply);

  if (!parsed) return;

  try {
    await authService.forgotPassword(parsed.email);
  } catch {
    request.log.error("Unable to process password reset request");
  }

  return sendSuccess(
    reply,
    200,
    "If an account exists with this email, you will receive a password reset link",
  );
}

export async function resetPasswordController(request: FastifyRequest, reply: FastifyReply) {
  const parsed = validateData(resetPasswordInput, request.body, reply);
  if (!parsed) return;

  await authService.resetPassword(parsed.token, parsed.newPassword);
  clearSessionCookie(reply);
  return sendSuccess(reply, 200, "Password reset successfully. Please log in again");
}

export async function changePasswordController(request: FastifyRequest, reply: FastifyReply) {
  const sessionToken = request.cookies[SESSION_COOKIE_NAME];
  if (!request.auth || !sessionToken) return sendError(reply, 401, "Unauthorized");

  const parsed = validateData(changePasswordInput, request.body, reply);
  if (!parsed) return;

  await authService.changePassword(request.auth, sessionToken, parsed.currentPassword, parsed.newPassword);
  return sendSuccess(reply, 200, "Password Change successfully");
}
