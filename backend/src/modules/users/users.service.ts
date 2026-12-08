import { ConflictError } from "@/common/errors/ConflictError";
import { userRepository } from "./users.repository";
import { NotFoundError } from "@/common/errors/NotFoundError";
import type { UpdateEmailInput, PasswordCheckInput, UpdateProfileInput } from "./users.types";
import { hashPassword, verifyPassword } from "@/common/utils/password";
import { UnauthorizedError } from "@/common/errors/UnauthorizedError";
import { makeOAuthCLient } from "@/lib/google";

export const userService = {
  getUserDetails: async (userId: string) => {
    const user = await userRepository.getUserDetailsById(userId);

    if (!user) {
      throw new NotFoundError("User not found!!");
    }

    return {
      ...user,
      driveAccounts: user.driveAccounts.map((account) => ({
        ...account,
        quotaTotal: account.quotaTotal?.toString() ?? null,
        quotaUsed: account.quotaUsed?.toString() ?? null,
      })),
      projects: user.projects,
    };
  },

  updateName: async (userId: string, payload: UpdateProfileInput) => {
    const existingUser = await userRepository.findById(userId);

    if (!existingUser) {
      throw new NotFoundError("User not found!!");
    }

    return userRepository.updateProfile(userId, payload);
  },

  updateEmail: async (userId: string, payload: UpdateEmailInput) => {
    const existingUser = await userRepository.findById(userId);

    if (!existingUser) {
      throw new NotFoundError("User not found!!");
    }

    const account = existingUser.accounts[0];

    if (!account?.passwordHash) {
      throw new UnauthorizedError("Password authentication unavailable");
    }

    const isPasswordValid = await verifyPassword(payload.password, account.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedError("Invalid Password");
    }

    const emailExists = await userRepository.findByEmail(payload.email);

    if (emailExists) {
      throw new ConflictError("Email already exists!!");
    }

    return await userRepository.updateProfile(userId, {
      emailVerified: false,
    });
  },

  updatePassword: async (userId: string, payload: PasswordCheckInput) => {
    const existingUser = await userRepository.findById(userId);

    if (!existingUser) {
      throw new NotFoundError("User not found!!");
    }

    const account = existingUser.accounts[0];

    if (!account?.passwordHash) {
      throw new UnauthorizedError("Password authentication unavailable");
    }

    const isPasswordValid = await verifyPassword(payload.password, account.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedError("Invalid Password");
    }

    const passwordHash = await hashPassword(payload.password);

    return await userRepository.updatePassword(userId, passwordHash);
  },

  deleteAccount: async (userId: string, payload: PasswordCheckInput) => {
    const existingUser = await userRepository.findById(userId);

    if (!existingUser) {
      throw new NotFoundError("User not found!!");
    }

    const account = existingUser.accounts[0];

    if (!account?.passwordHash) {
      throw new UnauthorizedError("Password authentication unavailable");
    }

    const isPasswordValid = await verifyPassword(payload.password, account.passwordHash);

    if (!isPasswordValid) {
      throw new UnauthorizedError("Invalid Password");
    }

    const client = makeOAuthCLient();

    const googleAccount = await userRepository.findDriveByUserId(userId);

    if (googleAccount?.refreshTokenEnc) {
      await client.revokeToken(googleAccount.refreshTokenEnc);
    }

    return await userRepository.deleteAccount(userId);
  },

  activeSessions: async (tokenHash: string) => {
    return await userRepository.activeSession(tokenHash);
  },

  deleteSingleSession: async (tokenHash: string) => {
    return await userRepository.deleteSession(tokenHash);
  },
};
