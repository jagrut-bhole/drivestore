import { hashPassword, verifyPassword } from "@/common/utils/password";
import { authRepositery } from "./auth.repository";
import { createSession } from "../sessions/session.service";
import type { RegisterInput, LoginInput } from "./auth.schema";
import type { AuthContext } from "./auth.types";
import { generateVerificationToken, hashToken } from "@/common/utils/crypto";
import { VERIFICATION_TOKEN_DURATION } from "./auth.constants";
import { sendVerificationEmail } from "@/lib/email/mailFunc";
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
    
    const user = await authRepositery.createUserWithCredentials({
      name: input.name,
      email: input.email,
      passwordHash,
      avatarSeed
    }, verification);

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
    const result = await authRepositery.verifyEmail(hashToken(token), (userId, tx) =>
      createSession({ userId, ...context }, tx),
    );
    if (!result) {
      throw new AppError("This verification link is invalid, expired, or already used.", 400);
    }
    return { user: result.user, ...result.sessionResult };
  },

  resendVerification: async (email: string) => {
    const { token, ...verification } = makeEmailVerification();
    const user = await authRepositery.replaceEmailVerification(email, verification);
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

    const { session, token } = await createSession({
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        status: user.status,
        createdAt: user.createdAt,
      },
      session,
      token,
    };
  },

  revokedCurrentSession: async (tokenHash: string) => {
    return authRepositery.revokedSession(tokenHash);
  },

  revokedAllSession: async (userId: string) => {
    return authRepositery.revokedAllSessions(userId);
  },

};
