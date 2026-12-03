import { hashPassword, verifyPassword } from "@/common/utils/password";
import { authRepositery } from "./auth.repository";
import { createSession } from "../sessions/session.service";
import type { RegisterInput, LoginInput } from "./auth.schema";
import type { AuthContext } from "./auth.types";
import { generateToken, hashToken } from "@/common/utils/crypto";
import { SESSION_EXPIRY } from "./auth.constants";
import { UnauthorizedError, ForbiddenError } from "@/common/errors";
import { seed } from "@/common/utils/seed";

export const authService = {
  registerUser: async (input: RegisterInput, context: AuthContext) => {
    const passwordHash = await hashPassword(input.password);
    
    const avatarSeed = seed;

    const user = await authRepositery.createUserWithCredentials({
      name: input.name,
      email: input.email,
      passwordHash,
      avatarSeed
    });

    const { session, token } = await createSession({
      userId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return {
      user,
      session,
      token,
      avatarSeed
    };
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

  refreshToken: async (token: string) => {
    const currentHashToken = hashToken(token);

    const now = new Date();

    const sessionCheck = await authRepositery.checkSession(token, now);

    if (!sessionCheck) {
      throw new UnauthorizedError("Invalid or Expried session!!");
    }

    const newToken = generateToken();
    const newTokenHash = hashToken(newToken);

    const sessionExpiry = new Date(now.getTime() + SESSION_EXPIRY);

    const sessionRotate = await authRepositery.updateSession({
      sessionCheck,
      currentHashToken,
      now,
      newTokenHash,
      sessionExpiry,
    });

    if (sessionRotate.count !== 1) {
      throw new UnauthorizedError("Session is invalid or already refreshed");
    }

    return {
      sessionCheck,
      sessionExpiry,
      newToken,
    };
  },
};
