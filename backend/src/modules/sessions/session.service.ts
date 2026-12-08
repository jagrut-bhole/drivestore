import { generateToken, hashToken } from "@/common/utils/crypto";
import { SESSION_DURATION } from "@/common/constants/auth.constants";
import type { CreateSessionInput } from "./session.types";
import { createSessionForUser } from "./session.repository";
import type { Prisma } from "@/generated/prisma/client";

export async function createSession(input: CreateSessionInput, db?: Prisma.TransactionClient) {
  const token = generateToken();

  const tokenHash = hashToken(token);

  const expiresAt = new Date(Date.now() + SESSION_DURATION * 1000);

  const session = await createSessionForUser(
    input,
    {
      tokenHash,
      expiresAt,
    },
    db,
  );

  return {
    session,
    token,
  };
}
