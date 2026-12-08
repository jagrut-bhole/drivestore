import { google, type drive_v3 } from "googleapis";
import { googleDecrypt } from "@/common/utils/crypto";
import { AppError } from "@/common/errors/AppError";
import { makeOAuthCLient } from "./google";

const folderMimeType = "application/vnd.google-apps.folder";
const options = { timeout: 5_000, retry: false };

export async function withDrive<T>(
  account: { status: string; refreshTokenEnc: string | null },
  operation: (drive: drive_v3.Drive) => Promise<T>,
) {
  if (account.status !== "ACTIVE" || !account.refreshTokenEnc) {
    throw new AppError("Reconnect the Google Drive account", 409, "DRIVE_NEEDS_RECONNECT");
  }
  const client = makeOAuthCLient();
  client.setCredentials({ refresh_token: googleDecrypt(account.refreshTokenEnc) });
  try {
    return await operation(google.drive({ version: "v3", auth: client }));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Google Drive operation failed", 502, "DRIVE_OPERATION_FAILED");
  }
}

async function findFolder(drive: drive_v3.Drive, condition: string) {
  let pageToken: string | undefined;
  do {
    const { data } = await drive.files.list(
      {
        q: `trashed = false and mimeType = '${folderMimeType}' and ${condition}`,
        fields: "files(id),nextPageToken",
        orderBy: "createdTime",
        pageSize: 10,
        pageToken,
      },
      options,
    );
    const id = data.files?.find((file) => file.id)?.id;
    if (id) return id;
    pageToken = data.nextPageToken ?? undefined;
  } while (pageToken);
  return null;
}

export async function createProjectFolder(drive: drive_v3.Drive, name: string, projectId: string) {
  let parentId = await findFolder(drive, "appProperties has { key='drivestore' and value='root' }");
  if (!parentId) {
    const root = await drive.files.create(
      {
        fields: "id",
        requestBody: {
          name: "DriveStore",
          mimeType: folderMimeType,
          appProperties: { drivestore: "root" },
        },
      },
      options,
    );
    parentId = root.data.id ?? null;
  }
  if (!parentId) throw new AppError("Unable to create DriveStore folder", 502);

  const escapedParent = parentId.replace(/[\\']/g, "\\$&");
  const existing = await findFolder(
    drive,
    `'${escapedParent}' in parents and appProperties has { key='projectId' and value='${projectId}' }`,
  );
  if (existing) return { folderId: existing, created: false };

  const folder = await drive.files.create(
    {
      fields: "id",
      requestBody: {
        name,
        mimeType: folderMimeType,
        parents: [parentId],
        appProperties: { projectId },
      },
    },
    options,
  );
  if (!folder.data.id) throw new AppError("Unable to create project folder", 502);
  return { folderId: folder.data.id, created: true };
}

export async function setFolderTrashed(drive: drive_v3.Drive, fileId: string, trashed: boolean) {
  await drive.files.update({ fileId, fields: "id", requestBody: { trashed } }, options);
}

export async function checkFolder(drive: drive_v3.Drive, fileId: string) {
  try {
    const { data } = await drive.files.get({ fileId, fields: "id,trashed,mimeType" }, options);
    return {
      exists: Boolean(data.id) && data.mimeType === folderMimeType,
      trashed: data.trashed === true,
    };
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      return { exists: false, trashed: false };
    }
    throw error;
  }
}
