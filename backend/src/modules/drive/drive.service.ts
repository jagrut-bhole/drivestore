import { driveRepositery } from "./drive.repositery";
import { DRIVE_SCOPES, makeOAuthCLient } from "@/lib/google";
import { verifyState, googleDecrypt, googleEncrypt, signState } from "@/common/utils/crypto";
import type { DriveCallbackInput } from "./drive.types";
import { env } from "@/config/env";
import { google } from "googleapis";
import { DriveAccountStatus } from "@/generated/prisma/enums";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/common/errors";

export const driveService = {
  driveConnection: async (userId: string, reconnect?: string) => {
    const account = reconnect
      ? await driveRepositery.findOwnedDriveAccount(userId, reconnect)
      : null;
    if (reconnect && !account) throw new NotFoundError("Drive account not found");
    if (
      (!account || account.status === "DISCONNECT") &&
      (await driveRepositery.countConnectedDriveAccounts(userId)) >= env.MAX_DRIVE_ACCOUNTS
    ) {
      throw new ConflictError("Drive account limit reached");
    }

    return makeOAuthCLient().generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: DRIVE_SCOPES,
      state: signState(userId, reconnect),
      login_hint: account?.googleEmail,
    });
  },

  driveCallback: async (data: DriveCallbackInput) => {
    const state = verifyState(data.state);

    if (!state) throw new UnauthorizedError("Invalid or expired OAuth state");

    const client = makeOAuthCLient();

    const { tokens } = await client.getToken(data.code);

    if (!tokens.refresh_token) throw new UnauthorizedError("Google did not return a refresh token");

    const scopes = tokens.scope?.split(" ") ?? [];

    const requiredScope = "https://www.googleapis.com/auth/drive.file";

    if (!scopes.includes(requiredScope)) {
      throw new ForbiddenError("Required Google Drive permissions weren't granted.");
    }

    if (!tokens.id_token) {
      throw new UnauthorizedError("Google ID token is invalid.");
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: env.G_DRIVE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedError("Google account authentication or validation failed.");
    }

    const { sub, email } = payload;

    if (state.reconnect) {
      const account = await driveRepositery.findOwnedDriveAccount(state.userId, state.reconnect);
      if (account?.googleSub !== sub) {
        throw new ConflictError("Reconnect with the original Google account");
      }
    }

    client.setCredentials(tokens);

    const drive = google.drive({
      version: "v3",
      auth: client,
    });

    const refreshTokenEnc = googleEncrypt(tokens.refresh_token);

    const about = await drive.about.get({
      fields: "storageQuota",
    });

    const quota = about.data.storageQuota;

    const quotaTotal = quota?.limit ? BigInt(quota.limit) : null;
    const quotaUsed = quota?.usage ? BigInt(quota.usage) : null;

    return driveRepositery.driveDetailsUpsert(
      {
        userId: state.userId,
        googleSub: sub,
        googleEmail: email,
        refreshToken: refreshTokenEnc,
        scopes,

        quotaUsed,
        quotaTotal,

        status: DriveAccountStatus.ACTIVE,
      },
      env.MAX_DRIVE_ACCOUNTS,
    );
  },

  getDriveAccount: async (userId: string, driveId: string) => {
    const account = await driveRepositery.findOwnedDriveAccount(userId, driveId);

    if (!account || account.status === DriveAccountStatus.DISCONNECT) {
      return {
        connected: false,
        account: false,
        quota: null,
      };
    }

    let quotaTotal = account.quotaTotal;
    let quotaUsed = account.quotaUsed;
    let lastCheckedAt = account.lastCheckedAt;

    const shouldRefresh = !lastCheckedAt || Date.now() - lastCheckedAt.getTime() > 5 * 60 * 1000;

    if (account.status === DriveAccountStatus.ACTIVE && account.refreshTokenEnc && shouldRefresh) {
      try {
        const client = makeOAuthCLient();

        client.setCredentials({
          refresh_token: googleDecrypt(account.refreshTokenEnc),
        });

        const drive = google.drive({
          version: "v3",
          auth: client,
        });

        const { data } = await drive.about.get({
          fields: "storageQuota",
        });

        const storageQuota = data.storageQuota;

        quotaUsed = storageQuota?.usage ? BigInt(storageQuota.usage) : null;

        quotaTotal = storageQuota?.limit ? BigInt(storageQuota.limit) : null;

        lastCheckedAt = new Date();

        await driveRepositery.updateDriveQuota({
          userId,
          driveId,
          quotaTotal,
          quotaUsed,
          lastCheckedAt,
        });
      } catch (error) {
        console.log("Error:: ", error);
      }
    }

    const used = quotaUsed ?? 0n;

    const remaining = quotaTotal !== null ? (quotaTotal > used ? quotaTotal - used : 0n) : null;

    const percentage =
      quotaTotal && quotaTotal > 0n ? Number((used * 10000n) / quotaTotal) / 100 : null;

    return {
      connected: true,
      account: {
        id: account.id,
        email: account.googleEmail,
        status: account.status,
        createdAt: account.createdAt,
      },
      quota: {
        total: quotaTotal?.toString() ?? null,
        used: quotaUsed?.toString() ?? null,
        remaining: remaining?.toString() ?? null,
        percentage,
        lastCheckedAt,
      },
    };
  },

  disconnectDriveAccount: async (userId: string, driveId: string) => {
    const account = await driveRepositery.findOwnedDriveAccount(userId, driveId);

    if (!account || account.status === DriveAccountStatus.DISCONNECT) {
      throw new NotFoundError("Drive Account not found!!");
    }

    await driveRepositery.disconnectDriveAccount(userId, driveId);

    if (account.refreshTokenEnc) {
      try {
        const client = makeOAuthCLient();

        await client.revokeToken(googleDecrypt(account.refreshTokenEnc));
      } catch (error) {
        console.log("Error: ", error);
      }
    }

    return {
      disconnected: true,
    };
  },
};
