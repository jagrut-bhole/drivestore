## Project Architecture

| Layer        | Responsibility                                             |
| ------------ | ---------------------------------------------------------- |
| `routes`     | Define endpoints, HTTP methods, hooks, and schemas         |
| `controller` | Extract request data and send responses                    |
| `service`    | Handle business logic and business rules                   |
| `repository` | Handle Prisma queries and database operations              |
| `schema`     | Define Zod validation schemas                              |
| `types`      | Define TypeScript types                                    |
| `plugins`    | Manage Fastify plugins and shared infrastructure           |
| `middleware` | Handle authentication, authorization, and request context  |
| `config`     | Manage environment variables and application configuration |

## Projects, Google Drive, and API keys

These routes use the DriveStore HTTP-only session cookie, except for the public
Google callback. JSON responses use the existing `{ success, message, error, data }`
envelope. Byte counts are decimal strings so large values retain their precision.

### Google Drive accounts

| Endpoint                             | Behavior                                                                                                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/drive/connect`             | Returns `{ url }` in `data`. `MAX_DRIVE_ACCOUNTS` defaults to `1`; set it to `5` when ready to allow five accounts. Optional `?reconnect=<driveId>` requires the same Google account and works at the limit for an already connected account. |
| `GET /api/drive/callback`            | Verifies signed state and Google identity, encrypts the refresh token, upserts the Drive account as active, stores its quota, and redirects to the dashboard.                                                                                 |
| `GET /api/drive/account/:driveId`    | Returns the account status and quota for an owned Drive account.                                                                                                                                                                              |
| `DELETE /api/drive/account/:driveId` | Disconnects an owned account. Detach it from its projects first.                                                                                                                                                                              |

### Projects

| Endpoint                          | Behavior                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/projects`               | Lists the user's projects.                                                                                                                                                                                                                                                                                                                                            |
| `POST /api/projects`              | Creates a project from `{ name }`.                                                                                                                                                                                                                                                                                                                                    |
| `GET /api/projects/:projectId`    | Returns settings, attached Drives, key summaries, and total recorded usage.                                                                                                                                                                                                                                                                                           |
| `PATCH /api/projects/:projectId`  | Renames an owned project with `{ name }`.                                                                                                                                                                                                                                                                                                                             |
| `DELETE /api/projects/:projectId` | Requires `{ confirmName, deleteDriveFiles?: boolean }`. Revokes keys, detaches Drives, and hides the project while preserving key and usage records. Drive files stay by default. With the flag enabled, the attached project folder moves to Google Drive trash, where it can generally be restored for up to 30 days. This does not restore the DriveStore project. |

### Project Drive

| Endpoint                                                | Behavior                                                                                                                                                                                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUT /api/projects/:projectId/drive`                    | Attaches one active, owned account using `{ driveAccountId }`. Finds or creates the DriveStore parent by its Google Drive app property, creates the project folder, and saves its ID. If saving fails, it attempts to trash the new folder. |
| `GET /api/projects/:projectId/drive`                    | Returns the attached account email, status, quota, and folder ID, or `null`.                                                                                                                                                                |
| `DELETE /api/projects/:projectId/drive/:driveAccountId` | Detaches the account without touching the folder. Returns `409 PROJECT_HAS_LIVE_OBJECTS` while there are non-deleted objects.                                                                                                               |
| `POST /api/projects/:projectId/drive/check`             | Returns `{ exists, trashed, healthy }`. A missing or inaccessible folder is unhealthy. An unattached project returns `409 DRIVE_NOT_ATTACHED`.                                                                                              |

### API keys

| Endpoint                                               | Behavior                                                                                                                                                                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/projects/:projectId/api-keys`               | Accepts `{ name, permissions, expiresAt? }` and returns the full secret once. Up to ten non-revoked, unexpired keys per project, including paused keys. Drive attachment is optional for key creation. |
| `GET /api/projects/:projectId/api-keys`                | Lists key prefixes, permissions, status, last use, and the latest 24 hourly request buckets.                                                                                                           |
| `GET /api/projects/:projectId/api-keys/:keyId`         | Returns key details and the latest seven days of recorded hourly usage.                                                                                                                                |
| `PATCH /api/projects/:projectId/api-keys/:keyId`       | Updates any of `name`, `permissions`, `expiresAt`, and `isActive`. Use `expiresAt: null` to remove the expiration and `isActive` to pause or resume.                                                   |
| `POST /api/projects/:projectId/api-keys/:keyId/rotate` | Copies settings to a new key and permanently revokes the old key in one transaction. Returns the new secret once. Usage remains on the original key.                                                   |
| `DELETE /api/projects/:projectId/api-keys/:keyId`      | Permanently revokes a key and sets `isActive=false`. Repeating the request on a revoked key succeeds.                                                                                                  |
| `GET /api/api-keys`                                    | Lists the user's key summaries across projects, including revoked keys from deleted projects.                                                                                                          |

The permissions are `READ`, `WRITE`, and `DELETE`. Usage is read from
`UsageHourly`.

## Project settings and statistics

These endpoints require the project owner's session cookie.

| Endpoint                                                                | Behavior                                                                                                                  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/projects/:projectId/settings`                                 | Returns saved settings, the effective per-file limit, and the platform's maximum per-file limit.                          |
| `PATCH /api/projects/:projectId/settings`                               | Updates the supplied settings and returns the saved result.                                                               |
| `GET /api/projects/:projectId/stats?range=24h\|7d\|30d`                 | Returns project traffic totals, a UTC time series from `UsageHourly`, stored bytes, object count, and cached Drive quota. |
| `GET /api/projects/:projectId/api-keys/:keyId/stats?range=24h\|7d\|30d` | Filters traffic to the selected key. Storage and Drive quotas remain project-wide because objects are owned by projects.  |

### Settings fields

- `allowedOrigins` accepts up to 20 exact HTTPS origins, plus HTTP localhost origins for development. Origins are normalized and deduplicated. Paths, credentials, queries, and fragments are rejected. To allow any origin, send `{ "allowedOrigins": ["*"], "confirmAllowAnyOrigin": true }`.
- `maxUploadBytes` accepts a positive byte count or `null` for the platform default. Configure `DEFAULT_UPLOAD_BYTES` and `MAX_UPLOAD_BYTES` in the backend environment. The defaults are 100 MiB and 1 GiB.
- `description` accepts text up to 2,000 characters or `null`.
- `allowedContentTypes` accepts exact MIME types such as `video/mp4` and subtype wildcards such as `image/*`. An empty array allows any type.
- `allowOverwrite` controls whether a PUT may replace an existing live object. The shared upload policy returns `409 OVERWRITE_DISABLED` when replacement is disabled.
- `storageLimitBytes` accepts a byte count or `null` to clear the project cap. A non-null cap requires a Drive attachment with known cached quota, covers current project usage, and cannot exceed cached Drive free space.
- `rateLimitPerMinute` is a positive per-project request ceiling in addition to the caller's per-key ceiling. Use `null` to clear it.

Byte counts can be submitted as safe JSON integers or decimal strings. Byte counts
in responses are strings. Statistics default to `24h` and include the current
UTC bucket. The 24-hour range groups by hour, and the longer ranges group by UTC
day. Empty buckets contain zeroes.

The object data API is absent from this checkout. The shared project data policy
is ready for its handlers to call with the actual request's `Origin` header,
per-minute request counts, and upload metadata. Apply the origin check after
API-key authentication on the actual request. CORS preflight has no API key.
The dashboard's cookie-authenticated CORS policy remains separate.

Apply the pending `added_project_settings_constraints` migration before using
these endpoints.
