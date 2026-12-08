import { AppError } from "@/common/errors/AppError";
import { ConflictError, NotFoundError } from "@/common/errors";
import { checkFolder, createProjectFolder, setFolderTrashed, withDrive } from "@/lib/drive";
import { projectRepository } from "./projects.repository";
import { projectKeyService } from "./keys/keys.service";
import type { FolderChange, LogError, ProjectDriveDetails } from "./projects.types";

function jsonBytes<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      typeof item === "bigint" ? item.toString() : item,
    ]),
  );
}

function driveView(drive: ProjectDriveDetails) {
  const { googleEmail, status, quotaUsed, quotaTotal, lastCheckedAt } = drive.driveAccount;
  return {
    driveAccountId: drive.driveAccountId,
    rootFolderId: drive.rootFolderId,
    createdAt: drive.createdAt,
    email: googleEmail,
    status,
    quota: {
      used: quotaUsed?.toString() ?? null,
      total: quotaTotal?.toString() ?? null,
      lastCheckedAt,
    },
  };
}

async function compensate(changes: FolderChange[], trashed: boolean, logError: LogError) {
  for (const { account, folderId } of changes) {
    try {
      await withDrive(account, (drive) => setFolderTrashed(drive, folderId, trashed));
    } catch {
      logError(`Unable to restore Drive folder state for folder ${folderId}`);
    }
  }
}

export function driveNotAttached() {
  return new AppError("Attach a Drive to this project", 409, "DRIVE_NOT_ATTACHED");
}

export const projectService = {
  create: async (userId: string, name: string) => {
    try {
      return jsonBytes(await projectRepository.create(userId, name));
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002")
        throw new ConflictError("Project name already exists");
      throw error;
    }
  },

  list: async (userId: string) => {
    return (await projectRepository.list(userId)).map(jsonBytes);
  },

  detail: async (userId: string, projectId: string) => {
    const project = await projectRepository.find(userId, projectId);
    if (!project) throw new NotFoundError("Project not found");
    const { drives, ...settings } = project;
    const [keys, { _sum }] = await Promise.all([
      projectKeyService.list(userId, projectId),
      projectRepository.usage(projectId),
    ]);
    return {
      ...jsonBytes(settings),
      drives: drives.map(driveView),
      keys,
      usage: {
        requests: _sum.requests ?? 0,
        ok: _sum.ok ?? 0,
        err4xx: _sum.err4xx ?? 0,
        err5xx: _sum.err5xx ?? 0,
        bytesIn: (_sum.bytesIn ?? 0n).toString(),
        bytesOut: (_sum.bytesOut ?? 0n).toString(),
      },
    };
  },

  rename: async (userId: string, projectId: string, name: string) => {
    try {
      return jsonBytes(await projectRepository.rename(userId, projectId, name));
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002")
        throw new ConflictError("Project name already exists");
      throw error;
    }
  },

  delete: async (
    userId: string,
    projectId: string,
    confirmName: string,
    deleteDriveFiles: boolean,
    logError: LogError,
  ) => {
    const changes: FolderChange[] = [];
    try {
      return await projectRepository.withLock(userId, projectId, async (tx) => {
        const name = await projectRepository.findProjectName(tx, projectId);
        if (name !== confirmName)
          throw new AppError("Project name confirmation does not match", 400);
        if (deleteDriveFiles) {
          const attached = await projectRepository.listAttachments(tx, projectId);
          for (const attachment of attached) {
            const account = await projectRepository.lockDrive(
              tx,
              userId,
              attachment.driveAccountId,
            );
            if (!account) throw new NotFoundError("Drive account not found");
            await withDrive(account, async (drive) => {
              const state = await checkFolder(drive, attachment.rootFolderId);
              if (!state.exists || state.trashed) return;
              await setFolderTrashed(drive, attachment.rootFolderId, true);
              changes.push({ account, folderId: attachment.rootFolderId });
            });
          }
        }
        await projectRepository.deleteProject(tx, projectId, new Date());
        return { deleted: true, foldersTrashed: changes.length };
      });
    } catch (error) {
      await compensate(changes, false, logError);
      throw error;
    }
  },

  attach: async (userId: string, projectId: string, driveAccountId: string, logError: LogError) => {
    const changes: FolderChange[] = [];
    try {
      return await projectRepository.withLock(userId, projectId, async (tx) => {
        if (await projectRepository.hasAttachment(tx, projectId)) {
          throw new ConflictError("This project already has an attached Drive");
        }
        const account = await projectRepository.lockDrive(tx, userId, driveAccountId);
        if (!account) throw new NotFoundError("Drive account not found");
        const name = await projectRepository.findProjectName(tx, projectId);
        const { folderId, created } = await withDrive(account, (drive) =>
          createProjectFolder(drive, name, projectId),
        );
        if (created) changes.push({ account, folderId });
        const attached = await projectRepository.addAttachment(
          tx,
          projectId,
          driveAccountId,
          folderId,
        );
        return driveView(attached);
      });
    } catch (error) {
      await compensate(changes, true, logError);
      throw error;
    }
  },

  getDrive: async (userId: string, projectId: string) => {
    const project = await projectRepository.find(userId, projectId);
    if (!project) throw new NotFoundError("Project not found");
    return project.drives[0] ? driveView(project.drives[0]) : null;
  },

  detach: async (userId: string, projectId: string, driveAccountId: string) => {
    return projectRepository.withLock(userId, projectId, async (tx) => {
      if (await projectRepository.hasLiveObjects(tx, projectId)) {
        throw new AppError("The project still has live objects", 409, "PROJECT_HAS_LIVE_OBJECTS");
      }

      const detached = await projectRepository.removeAttachment(tx, projectId, driveAccountId);
      if (!detached) throw new NotFoundError("Project Drive attachment not found");

      return { detached: true };
    });
  },

  checkDrive: async (userId: string, projectId: string) => {
    const project = await projectRepository.find(userId, projectId);

    if (!project) throw new NotFoundError("Project not found");

    const [attachment] = await projectRepository.attached(userId, projectId);

    if (!attachment) throw driveNotAttached();

    const state = await withDrive(attachment.driveAccount, (drive) =>
      checkFolder(drive, attachment.rootFolderId),
    );

    return {
      exists: state.exists,
      trashed: state.trashed,
      healthy: state.exists && !state.trashed,
    };
  },
};
