export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  avatarSeed: string;
}

export interface AuthContext {
  ipAddress?: string;
  userAgent?: string;
}

export interface VerificationData {
  tokenHash: string;
  expiresAt: Date;
}
