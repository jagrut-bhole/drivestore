import { driveRepositery } from "./drive.repositery";
import { DRIVE_SCOPES, makeOAuthCLient } from "@/lib/google";
import {
  verifyState,
  googleDecrypt,
  googleEncrypt,
  signState,
} from "@/common/utils/crypto";
import type { DriveCallbackInput } from "./drive.types";
import { env } from "@/config/env";
import { google } from "googleapis";
import { DriveAccountStatus } from "@/generated/prisma/enums";
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/common/errors";
import { ExternalServiceError } from "@/common/errors/ExternalServiceError";
import { InternalServerError } from "@/common/errors/InternalServerError";

export const driveService = {
  driveConnection: async (userId: string) => {
    const existingAccounts = await driveRepositery.countConnectedDriveAccounts(userId);

    if (existingAccounts) {
      throw new Error("LIMIT_REACHED");
    } else {
      const authorizationUrl = makeOAuthCLient().generateAuthUrl({
        access_type: "offline",
        prompt: "consent",
        scope: DRIVE_SCOPES,
        state: signState(userId),
      });

      return authorizationUrl;
    }
  },

  driveCallback: async (data: DriveCallbackInput) => {
    const state = verifyState(data.state);

    if (!state) throw new UnauthorizedError("Invalid State");

    const client = makeOAuthCLient();

    const { tokens } = await client.getToken(data.code);

    if (!tokens.refresh_token) throw new UnauthorizedError("");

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

    const owner = await driveRepositery.findByGoogleSub(sub);

    if (owner && owner.userId !== state.userId)
      throw new ConflictError("Drive account is already associated with another user.");

    client.setCredentials(tokens);

    const drive = google.drive({
      version: "v3",
      auth: client,
    });

    const { data: folder } = await drive.files.create({
      requestBody: {
        name: "DriveStore",
        description: "DriveStore created by UNBUILD STUDIO: JAX",
        mimeType: "application/vnd.google-apps.folder",
        appProperties: {
          drivestore: "root",
        },
      },
      fields: "id",
    });

    if (!folder.id) {
      throw new ExternalServiceError("Google Drive API or external service operation failed.");
    }

    const refreshTokenEnc = googleEncrypt(tokens.refresh_token);

    const about = await drive.about.get({
      fields: "storageQuota",
    });

    const quota = about.data.storageQuota;

    const quotaTotal = quota?.limit ? BigInt(quota.limit) : null;
    const quotaUsed = quota?.usage ? BigInt(quota.usage) : null;

    try {
      return await driveRepositery.driveDetailsUpsert({
        userId: state.userId,
        googleSub: sub,
        googleEmail: email,
        refreshToken: refreshTokenEnc,
        scopes,
        folderId: folder.id,

        quotaUsed,
        quotaTotal,

        status: DriveAccountStatus.ACTIVE,
      });
    } catch (error) {
      throw new InternalServerError("Unable to create Drive Entry");
    }
  },

  getDriveAccount: async (userId: string, driveId: string) => {
    const account = await driveRepositery.findOwnedDriveAccount(
      userId,
      driveId,
    );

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

    const shouldRefresh =
      !lastCheckedAt || Date.now() - lastCheckedAt.getTime() > 5 * 60 * 1000;

    if (
      account.status === DriveAccountStatus.ACTIVE &&
      account.refreshTokenEnc &&
      shouldRefresh
    ) {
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

    const remaining =
      quotaTotal !== null ? (quotaTotal > used ? quotaTotal - used : 0n) : null;

    const percentage =
      quotaTotal && quotaTotal > 0n
        ? Number((used * 10000n) / quotaTotal) / 100
        : null;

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
    const account = await driveRepositery.findOwnedDriveAccount(
      userId,
      driveId,
    );
    
    if (!account || account.status === DriveAccountStatus.DISCONNECT) {
      throw new NotFoundError("Drive Account not found!!");
    }

    if (account.refreshTokenEnc) {
      try {
        const client = makeOAuthCLient();

        await client.revokeToken(googleDecrypt(account.refreshTokenEnc));
      } catch (error) {
        console.log("Error: ", error);
      }
    }

    await driveRepositery.disconnectDriveAccount(userId, driveId);

    return {
      disconnected: true,
    };
  },
};
