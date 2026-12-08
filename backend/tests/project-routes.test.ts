import { afterAll, expect, mock, spyOn, test } from "bun:test";
import cookie from "@fastify/cookie";
import Fastify from "fastify";
import type { drive_v3 } from "googleapis";
import { registerErrorHandler } from "../src/common/errors/errorHandler";
import { commonSwaggerSchemas } from "../src/common/swagger/swagger.schema";
import { signState, verifyState } from "../src/common/utils/crypto";
import { apiV1Module } from "../src/modules/api-v1/api-v1.module";
import { createProjectFolder } from "../src/lib/drive";
import { createKeyInput, updateKeyInput } from "../src/modules/projects/keys/keys.schema";
import { projectKeyRepository } from "../src/modules/projects/keys/keys.repository";
import { projectKeyService } from "../src/modules/projects/keys/keys.service";
import { projectRepository } from "../src/modules/projects/projects.repository";
import { deleteProjectInput } from "../src/modules/projects/projects.schema";
import { projectDataPolicy } from "../src/modules/projects/settings/settings.policy";
import { projectSettingsRepository } from "../src/modules/projects/settings/settings.repository";
import { updateProjectSettingsInput } from "../src/modules/projects/settings/settings.schema";
import { projectSettingsService } from "../src/modules/projects/settings/settings.service";

const app = Fastify();
app.addSchema(commonSwaggerSchemas);
registerErrorHandler(app);
await app.register(cookie);
await app.register(apiV1Module, { prefix: "/api" });
await app.ready();
afterAll(() => app.close());

test("rotation keeps the key settings and stores only the new secret's hash", async () => {
  const existing = {
    id: "old-key",
    projectId: "project",
    name: "Uploads",
    permissions: ["WRITE" as const],
    keyPrefix: "old-prefix",
    isActive: false,
    lastUsedAt: null,
    revokedAt: null,
    expiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const tx = {} as never;
  const lock = spyOn(projectRepository, "withLock").mockImplementation(
    async (_userId, _projectId, operation) => operation(tx),
  );
  const find = spyOn(projectKeyRepository, "findKey").mockResolvedValue(existing);
  const revoke = spyOn(projectKeyRepository, "revokeKey").mockResolvedValue({
    ...existing,
    revokedAt: new Date(),
    keyHash: "old-hash",
  });
  const create = spyOn(projectKeyRepository, "createKey").mockImplementation(async (_tx, data) => ({
    ...existing,
    id: "new-key",
    keyPrefix: data.keyPrefix,
  }));
  try {
    const result = await projectKeyService.rotate("owner", "project", existing.id);
    expect(revoke).toHaveBeenCalledWith(tx, existing.id, expect.any(Date));
    const stored = create.mock.calls[0]?.[1];
    expect(stored).toMatchObject({
      name: existing.name,
      permissions: existing.permissions,
      isActive: false,
      keyHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(stored).not.toHaveProperty("key");
    expect(result).toMatchObject({ id: "new-key", status: "PAUSED", key: expect.any(String) });
    expect(result).not.toHaveProperty("keyHash");
  } finally {
    lock.mockRestore();
    find.mockRestore();
    revoke.mockRestore();
    create.mockRestore();
  }
});

test("project, attachment, and key routes are mounted and require a session", async () => {
  const project = "/api/projects/00000000-0000-4000-8000-000000000001";
  const id = "00000000-0000-4000-8000-000000000002";
  const routes = [
    ["GET", "/api/projects"],
    ["POST", "/api/projects"],
    ["GET", project],
    ["PATCH", project],
    ["DELETE", project],
    ["GET", `${project}/settings`],
    ["PATCH", `${project}/settings`],
    ["GET", `${project}/stats`],
    ["GET", `${project}/api-keys/${id}/stats`],
    ["PUT", `${project}/drive`],
    ["GET", `${project}/drive`],
    ["DELETE", `${project}/drive/${id}`],
    ["POST", `${project}/drive/check`],
    ["POST", `${project}/api-keys`],
    ["GET", `${project}/api-keys`],
    ["GET", `${project}/api-keys/${id}`],
    ["PATCH", `${project}/api-keys/${id}`],
    ["POST", `${project}/api-keys/${id}/rotate`],
    ["DELETE", `${project}/api-keys/${id}`],
    ["GET", "/api/api-keys"],
    ["GET", "/api/drive/connect"],
  ] as const;

  for (const [method, url] of routes) {
    const response = await app.inject({ method, url });
    expect(response.statusCode).toBe(401);
  }
});

test("settings normalize exact origins and require explicit wildcard confirmation", () => {
  expect(
    updateProjectSettingsInput.parse({
      allowedOrigins: [
        "HTTPS://APP.EXAMPLE.COM///",
        "https://app.example.com",
        "http://localhost:3000",
      ],
      maxUploadBytes: "100",
    }),
  ).toEqual({
    allowedOrigins: ["https://app.example.com", "http://localhost:3000"],
    maxUploadBytes: 100n,
  });
  for (const origin of [
    "https://app.example.com/path",
    "https://*.example.com",
    "https://app.example.com/?a=1",
    "*",
  ]) {
    expect(updateProjectSettingsInput.safeParse({ allowedOrigins: [origin] }).success).toBe(false);
  }
  expect(
    updateProjectSettingsInput.safeParse({
      allowedOrigins: ["*"],
      confirmAllowAnyOrigin: true,
    }).success,
  ).toBe(true);
});

test("the data policy rejects foreign origins, overwrites, and excess project requests", () => {
  const settings = { allowedOrigins: ["https://app.example.com"], rateLimitPerMinute: 2 };
  const request = { keyLimitPerMinute: 5, keyRequestsThisMinute: 0, projectRequestsThisMinute: 0 };
  expect(() =>
    projectDataPolicy.assertRequest(settings, { ...request, origin: "https://other.example.com" }),
  ).toThrow("Origin is not allowed");
  expect(() =>
    projectDataPolicy.assertRequest(settings, { ...request, projectRequestsThisMinute: 2 }),
  ).toThrow("Too many requests");
  expect(() =>
    projectDataPolicy.assertUpload(
      {
        maxUploadBytes: 20n,
        storageLimitBytes: 50n,
        usedBytes: 40n,
        allowedContentTypes: ["image/*"],
        allowOverwrite: false,
      },
      { size: 10n, contentType: "image/png", existingSize: 2n, driveFreeBytes: 100n },
    ),
  ).toThrow("An object already exists");
});

test("key statistics fill empty buckets and preserve large byte counts", async () => {
  const project = spyOn(projectSettingsRepository, "findStatsProject").mockResolvedValue({
    usedBytes: 5n,
    objectCount: 1,
    drives: [],
  });
  const usage = spyOn(projectSettingsRepository, "findUsageBuckets").mockImplementation(
    async (_projectId, from) => [
      {
        bucket: from,
        requests: 3n,
        ok: 2n,
        err4xx: 1n,
        err5xx: 0n,
        bytesIn: "9007199254740993",
        bytesOut: "20",
      },
    ],
  );
  try {
    const result = await projectSettingsService.getStats("owner", "project", "7d", "key");
    expect(project).toHaveBeenCalledWith("owner", "project", "key");
    expect(usage).toHaveBeenCalledWith("project", expect.any(Date), expect.any(Date), "day", "key");
    expect(result.series).toHaveLength(7);
    expect(result.series[1]?.requests).toBe(0);
    expect(result.totals).toMatchObject({ requests: 3, bytesIn: "9007199254740993" });
    expect(result.storageScope).toBe("project");
  } finally {
    project.mockRestore();
    usage.mockRestore();
  }
});

test("OAuth callback is public and rejects invalid state before contacting Google", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/api/drive/callback?code=unused&state=invalid",
  });
  expect(response.statusCode).toBe(302);
  expect(new URL(String(response.headers.location)).searchParams.get("drive")).toBe("error");

  const state = signState("user", "owned-drive");
  expect(verifyState(state)).toEqual({ userId: "user", reconnect: "owned-drive" });
  expect(verifyState(`${state}x`)).toBeNull();
});

test("project delete defaults to preserving files and keys distinguish pause from revoke", () => {
  expect(deleteProjectInput.parse({ confirmName: "Demo" }).deleteDriveFiles).toBe(false);
  expect(createKeyInput.parse({ name: "Demo", permissions: ["READ", "READ"] }).permissions).toEqual(
    ["READ"],
  );
  expect(updateKeyInput.parse({ isActive: false, expiresAt: null })).toEqual({
    isActive: false,
    expiresAt: null,
  });
});

test("reattachment reuses a tagged project folder without creating anything", async () => {
  const list = mock()
    .mockResolvedValueOnce({ data: { files: [], nextPageToken: "next-page" } })
    .mockResolvedValueOnce({ data: { files: [{ id: "parent-folder" }] } })
    .mockResolvedValueOnce({ data: { files: [{ id: "project-folder" }] } });
  const create = mock();
  const drive = { files: { list, create } } as unknown as drive_v3.Drive;

  await expect(createProjectFolder(drive, "Demo", "project-id")).resolves.toEqual({
    folderId: "project-folder",
    created: false,
  });
  expect(list).toHaveBeenCalledTimes(3);
  expect(create).not.toHaveBeenCalled();
});
