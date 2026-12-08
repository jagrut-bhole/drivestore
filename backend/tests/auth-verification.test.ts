import { afterAll, afterEach, expect, mock, spyOn, test } from "bun:test";
import cookie from "@fastify/cookie";
import Fastify from "fastify";
import { registerErrorHandler } from "../src/common/errors/errorHandler";
import { commonSwaggerSchemas } from "../src/common/swagger/swagger.schema";
import { generateVerificationToken, hashToken } from "../src/common/utils/crypto";
import { hashPassword } from "../src/common/utils/password";
import * as mail from "../src/lib/email/mailFunc";
import { authRepositery } from "../src/modules/auth/auth.repository";
import authRoutes from "../src/modules/auth/auth.routes";
import { authService } from "../src/modules/auth/auth.service";
import rateLimitPlugin from "../src/plugins/rate-limit.plugin";

const user = {
  id: "user-id",
  name: "DriveStore User",
  email: "user@example.com",
  emailVerified: false,
  status: "ACTIVE" as const,
  createdAt: new Date(),
};

const app = Fastify();
app.addSchema(commonSwaggerSchemas);
registerErrorHandler(app);
await app.register(cookie);
await app.register(rateLimitPlugin);
await app.register(authRoutes, { prefix: "/api/auth" });

afterEach(() => mock.restore());
afterAll(() => app.close());

test("forgot-password gives the same response on success and mail failure", async () => {
  const forgot = spyOn(authService, "forgotPassword")
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("Mail delivery failed"));

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      payload: { email: " USER@example.com " },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().message).toBe(
      "If an account exists with this email, you will receive a password reset link",
    );
  }
  expect(forgot).toHaveBeenCalledWith(user.email);
});

test("reset-password passes a hashed token and password and clears the cookie", async () => {
  const repository = spyOn(authRepositery, "resetPassword").mockResolvedValue(true);
  const { token, tokenHash } = generateVerificationToken();
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/reset-password",
    payload: { token, newPassword: "a-new-long-password" },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json().message).toBe("Password reset successfully. Please log in again");
  expect(response.cookies[0]).toMatchObject({ name: "app_session", value: "" });
  expect(repository).toHaveBeenCalledWith(tokenHash, expect.stringMatching(/^\$2/));
});

test("change-password requires a session", async () => {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/change-password",
    payload: { currentPassword: "old-password", newPassword: "a-new-long-password" },
  });
  expect(response.statusCode).toBe(401);
});

test("change-password checks the current password and passes the requesting session to the repository", async () => {
  const currentPassword = "the-current-password";
  const passwordHash = await hashPassword(currentPassword);
  const sessionToken = "current-session-token";
  spyOn(authRepositery, "findCredentialsAccount").mockResolvedValue({
    ...user,
    emailVerified: true,
    accounts: [
      {
        id: "account-id",
        providerId: "credentials",
        providerAccountId: user.email,
        passwordHash,
      },
    ],
  });
  const change = spyOn(authRepositery, "changePassword").mockResolvedValue(true);
  await expect(
    authService.changePassword(user, sessionToken, "incorrect-password", "a-new-long-password"),
  ).rejects.toThrow("Current password is incorrect");
  expect(change).not.toHaveBeenCalled();
  await authService.changePassword(user, sessionToken, currentPassword, "a-new-long-password");
  expect(change).toHaveBeenCalledWith(
    expect.objectContaining({
      userId: user.id,
      sessionTokenHash: hashToken(sessionToken),
      currentPasswordHash: passwordHash,
    }),
  );
});

test("registration returns the user and leaves the browser signed out", async () => {
  spyOn(authService, "registerUser").mockResolvedValue({ user, avatarSeed: "avatar" });
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { name: user.name, email: user.email, password: "a-long-password" },
  });
  expect(response.statusCode).toBe(201);
  expect(response.cookies).toHaveLength(0);
  expect(response.json().data.user.emailVerified).toBe(false);
  expect(response.json().data.session).toBeUndefined();
});

test("verification sends a welcome email and sets an HTTP-only session cookie", async () => {
  const { token, tokenHash } = generateVerificationToken();
  expect(hashToken(token)).toBe(tokenHash);
  const welcome = spyOn(mail, "sendWelcomeEmail").mockResolvedValue({ id: "email-id" });
  const verify = spyOn(authService, "verifyEmail").mockResolvedValue({
    user: { ...user, emailVerified: true },
    session: { id: "session-id", userId: user.id, createdAt: new Date(), expiresAt: new Date() },
    token: "session-token",
  });
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/verify-email",
    payload: { token },
  });
  expect(response.statusCode).toBe(200);
  expect(verify).toHaveBeenCalledWith(token, expect.any(Object));
  expect(welcome).toHaveBeenCalledWith(user.email, user.name);
  expect(response.cookies[0]).toMatchObject({ name: "app_session", httpOnly: true });
  expect(response.json().data.token).toBeUndefined();
});

test("resend normalizes email and rate limits repeated requests", async () => {
  const resend = spyOn(authService, "resendVerification").mockResolvedValue(undefined);
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/resend-verification",
      payload: { email: " USER@example.com " },
    });
    expect(response.statusCode).toBe(attempt < 3 ? 200 : 429);
  }
  expect(resend).toHaveBeenCalledTimes(3);
  expect(resend).toHaveBeenCalledWith(user.email);
});

test("unverified credentials and an invalid verification link cannot start a session", async () => {
  const password = "a-long-password";
  spyOn(authRepositery, "findCredentialsAccount").mockResolvedValue({
    ...user,
    accounts: [
      {
        id: "account-id",
        providerId: "credentials",
        providerAccountId: user.email,
        passwordHash: await hashPassword(password),
      },
    ],
  });
  spyOn(authRepositery, "verifyEmail").mockResolvedValue(null);

  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: user.email, password },
  });
  expect(login.statusCode).toBe(403);
  expect(login.cookies).toHaveLength(0);

  const verification = await app.inject({
    method: "POST",
    url: "/api/auth/verify-email",
    payload: { token: generateVerificationToken().token },
  });
  expect(verification.statusCode).toBe(400);
  expect(verification.cookies).toHaveLength(0);
});
