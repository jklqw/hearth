import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { audit } from "../services/audit.js";
import { hashPassword } from "../services/passwords.js";

const SyncUserBodySchema = z.object({
  email: z.string().email().max(255),
  displayName: z.string().min(1).max(255),
  password: z.string().min(1).max(256).optional(),
});

function verifyServiceToken(authHeader: string | undefined, expected: string | undefined): boolean {
  if (!expected || !expected.trim()) return false;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const candidate = authHeader.slice("Bearer ".length).trim();
  if (!candidate) return false;
  const a = createHash("sha256").update(candidate, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/**
 * Internal service-authenticated user sync endpoint (Drive -> Hearth).
 * Fail-closed when DRIVE_SERVICE_TOKEN is unset; never logs passwords or tokens.
 */
export async function internalUsersRoutes(app: FastifyInstance): Promise<void> {
  app.post("/internal/users/sync", async (request, reply) => {
    const authHeader =
      typeof request.headers.authorization === "string"
        ? request.headers.authorization
        : undefined;
    if (!verifyServiceToken(authHeader, app.env.DRIVE_SERVICE_TOKEN)) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Service authentication failed",
          requestId: request.id,
        },
      });
    }

    const body = SyncUserBodySchema.parse(request.body ?? {});
    const emailNorm = body.email.toLowerCase();
    const existing = await app.prisma.user.findUnique({ where: { emailNorm } });

    if (existing) {
      const updated = await app.prisma.user.update({
        where: { id: existing.id },
        data: {
          displayName: body.displayName.trim() || existing.displayName,
          ...(body.password ? { passwordHash: await hashPassword(body.password) } : {}),
        },
      });
      await audit(app.prisma, {
        action: "auth.user.synced",
        outcome: "success",
        userId: updated.id,
        requestId: request.id,
        metadata: { source: "drive", created: false },
      });
      return reply.status(200).send({
        id: updated.id,
        email: updated.email,
        displayName: updated.displayName,
        created: false,
      });
    }

    const passwordHash = await hashPassword(body.password ?? randomBytes(32).toString("base64url"));
    const created = await app.prisma.user.create({
      data: {
        email: body.email,
        emailNorm,
        passwordHash,
        displayName: body.displayName.trim() || body.email.split("@")[0] || "User",
      },
    });

    const startPlan = await app.prisma.plan.findUnique({ where: { slug: "start" } });
    if (startPlan) {
      await app.prisma.userEntitlement.upsert({
        where: { userId: created.id },
        update: {},
        create: { userId: created.id, planId: startPlan.id, quotaState: "ok" },
      });
    }

    await audit(app.prisma, {
      action: "auth.user.synced",
      outcome: "success",
      userId: created.id,
      requestId: request.id,
      metadata: { source: "drive", created: true },
    });

    return reply.status(201).send({
      id: created.id,
      email: created.email,
      displayName: created.displayName,
      created: true,
    });
  });
}
