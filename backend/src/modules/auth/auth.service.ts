import { hashPassword, verifyPassword } from "@/common/utils/password";
import { authRepositery } from "./auth.repository";
import { createSession } from "../sessions/session.service";
import type { RegisterInput, LoginInput } from "./auth.schema";
import type { AuthContext } from "./auth.types";
import { generateVerificationToken, hashToken } from "@/common/utils/crypto";
import { VERIFICATION_TOKEN_DURATION } from "./auth.constants";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/lib/email/mailFunc";
import { PASSWORD_RESET_TOKEN_DURATION } from "@/common/constants/auth.constants";
import { AppError } from "@/common/errors/AppError";
import { UnauthorizedError, ForbiddenError } from "@/common/errors";
import { seed } from "@/common/utils/seed";

function makeEmailVerification() {
  return {
    ...generateVerificationToken(),
    expiresAt: new Date(Date.now() + VERIFICATION_TOKEN_DURATION * 1000),
  };
}

export const authService = {
  registerUser: async (input: RegisterInput) => {
    const passwordHash = await hashPassword(input.password);

    const avatarSeed = seed;

    const { token, ...verification } = makeEmailVerification();

    const user = await authRepositery.createUserWithCredentials(
      {
        name: input.name,
        email: input.email,
        passwordHash,
        avatarSeed,
      },
      verification,
    );

    try {
      await sendVerificationEmail(user.email, user.name, token);
    } catch {
      throw new AppError(
        "Account created, but the verification email could not be sent. Please request a new link in a minute.",
        503,
      );
    }

    return { user, avatarSeed };
  },

  verifyEmail: async (token: string, context: AuthContext) => {
    const result = await authRepositery.verifyEmail(
      hashToken(token),
      (userId, tx) => createSession({ userId, ...context }, tx),
    );
    if (!result) {
      throw new AppError(
        "This verification link is invalid, expired, or already used.",
        400,
      );
    }
    return { user: result.user, ...result.sessionResult };
  },

  resendVerification: async (email: string) => {
    const { token, ...verification } = makeEmailVerification();
    const user = await authRepositery.replaceEmailVerification(
      email,
      verification,
    );
    if (!user) return;

    try {
      await sendVerificationEmail(user.email, user.name, token);
    } catch {
      // The mail adapter logs delivery failures. Keep the public response generic.
      console.log("Fail to send mail!!");
    }
  },

  loginUser: async (input: LoginInput, context: AuthContext) => {
    const user = await authRepositery.findCredentialsAccount(input.email);

    const account = user?.accounts[0];
    if (!user || !account?.passwordHash) {
      throw new UnauthorizedError("Invalid email or password");
    }

    if (user.status !== "ACTIVE") {
      throw new ForbiddenError("Your account is currently unavailable");
    }

    const isPasswordValid = await verifyPassword(
      input.password,
      account.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedError("Invalid email or password");
    }

    if (!user.emailVerified) {
      throw new ForbiddenError("Please verify your email before signing in.");
    }

    const result = await authRepositery.createSessionWithCurrentCredentials(
      user.id,
      account.id,
      account.passwordHash,
      (tx) => createSession({ userId: user.id, ...context }, tx),
    );
    if (!result) throw new UnauthorizedError("Invalid email or password");

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        status: user.status,
        createdAt: user.createdAt,
      },
      ...result,
    };
  },

  revokedCurrentSession: async (tokenHash: string) => {
    return authRepositery.revokedSession(tokenHash);
  },

  revokedAllSession: async (userId: string) => {
    return authRepositery.revokedAllSessions(userId);
  },

  forgotPassword: async (email: string) => {
    const { token, tokenHash } = generateVerificationToken();
    const user = await authRepositery.createPasswordReset(email, {
      tokenHash,
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TOKEN_DURATION * 1000),
    });

    if (user) await sendPasswordResetEmail(user.email, user.name, token);
  },

  resetPassword: async (token: string, newPassword: string) => {
    const passwordHash = await hashPassword(newPassword);
    const changed = await authRepositery.resetPassword(hashToken(token), passwordHash);
    if (!changed) {
      throw new AppError("This password reset link is invalid, expired, or already used.", 400);
    }
  },

  changePassword: async (
    user: { id: string; email: string },
    sessionToken: string,
    currentPassword: string,
    newPassword: string,
  ) => {
    const credentials = await authRepositery.findCredentialsAccount(user.email);
    const account = credentials?.accounts[0];
    if (
      credentials?.id !== user.id ||
      !account?.passwordHash ||
      !(await verifyPassword(currentPassword, account.passwordHash))
    ) {
      throw new UnauthorizedError("Current password is incorrect");
    }

    const changed = await authRepositery.changePassword({
      userId: user.id,
      sessionTokenHash: hashToken(sessionToken),
      accountId: account.id,
      currentPasswordHash: account.passwordHash,
      newPasswordHash: await hashPassword(newPassword),
    });
    if (!changed) {
      throw new UnauthorizedError("Your credentials or session changed. Please log in again.");
    }
  },
};
