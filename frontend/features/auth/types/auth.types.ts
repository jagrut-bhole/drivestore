export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  status: string;
  createdAt: string;
  driveAccounts: DriveAccount[];
}

export interface DriveAccount {
  id: string;
  googleEmail: string;
  status: "ACTIVE" | "NEEDS_RECONNECT" | "DISCONNECT";
  quotaTotal: string | null;
  quotaUsed: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
}

export interface LoginResponse {
  user: User;
  session: { id: string; userId: string; expiresAt: string };
}
