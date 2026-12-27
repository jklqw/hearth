import type { FastifyInstance, FastifyRequest } from "fastify";
import { AppError } from "../lib/errors.js";
import { isAdminUserId } from "../services/abuse-policy.js";
import { audit } from "../services/audit.js";
import { requireAuth } from "./auth.js";

export type AdminUserRole = "USER" | "ADMIN" | "OWNER";

export function isAdminRole(role?: string | null): boolean {
  return role === "ADMIN" || role === "OWNER";
}

export function isOwnerRole(role?: string | null): boolean {
  return role === "OWNER";
}

export function hasAdminAccess(
  user: { id: string; role?: string | null },
  adminUserIdsEnv?: string,
): boolean {
  return isAdminRole(user.role) || isAdminUserId(user.id, adminUserIdsEnv);
}

/**
 * Fail-closed RBAC guard allowing ADMIN or OWNER users (or explicit ADMIN_USER_IDS).
 * Always enforces authentication first (401) and records an audit event on denial (403).
 */
export async function requireAdmin(request: FastifyRequest): Promise<void> {
  await requireAuth(request);
  const user = request.user!;

  if (!hasAdminAccess(user, request.server.env.ADMIN_USER_IDS)) {
    await audit(request.server.prisma, {
      action: "admin.access.denied",
      outcome: "denied",
      userId: user.id,
      requestId: request.id,
      metadata: {
        method: request.method,
        path: request.url.split("?")[0],
        role: user.role ?? "USER",
        required: "ADMIN",
      },
    }).catch(() => {});
    throw AppError.forbidden("ADMIN_REQUIRED", "Administrator privileges required");
  }
}

/**
 * Fail-closed RBAC guard allowing strictly OWNER users.
 */
export async function requireOwner(request: FastifyRequest): Promise<void> {
  await requireAuth(request);
  const user = request.user!;

  if (!isOwnerRole(user.role)) {
    await audit(request.server.prisma, {
      action: "admin.access.denied",
      outcome: "denied",
      userId: user.id,
      requestId: request.id,
      metadata: {
        method: request.method,
        path: request.url.split("?")[0],
        role: user.role ?? "USER",
        required: "OWNER",
      },
    }).catch(() => {});
    throw AppError.forbidden("OWNER_REQUIRED", "Owner privileges required");
  }
}

export async function adminAuthPlugin(app: FastifyInstance): Promise<void> {
  app.decorate("requireAdmin", requireAdmin);
  app.decorate("requireOwner", requireOwner);
}

declare module "fastify" {
  interface FastifyInstance {
    requireAdmin: typeof requireAdmin;
    requireOwner: typeof requireOwner;
  }
}
