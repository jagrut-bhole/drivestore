import type { FastifyRequest, FastifyReply } from "fastify";
import { SESSION_COOKIE_NAME } from "@/common/constants/auth.constants";
import { hashToken } from "@/common/utils/crypto";
import { sendError } from "@/common/utils/responseHandler";
import { prisma } from "@/lib/prisma";

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  try {
    const token = request.cookies[SESSION_COOKIE_NAME];

    if (!token) {
      return sendError(reply, 401, "Authentication Required!!");
    }

    const tokenHash = hashToken(token);

    const session = await prisma.session.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      select: {
        id: true,
        user: {
          select: {
            id: true,
            email: true,
            emailVerified: true,
          },
        },
      },
    });

    if (!session) {
      return sendError(reply, 401, "Session expired or revoked!!");
    }

    request.auth = {
      id: session?.user.id,
      email: session?.user.email,
      emailVerified: session?.user.emailVerified,
    };
  } catch (error: unknown) {
    request.log.error(error);
    return sendError(
      reply,
      401,
      "Unauthorized. Invalid or expired access token",
    );
  }
}
