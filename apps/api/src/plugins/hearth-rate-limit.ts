import type { FastifyReply, FastifyRequest } from "fastify";
import { hashToken, SESSION_COOKIE } from "../services/sessions.js";

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const HEARTH_MUTATION_PREFIXES = [
  "/api/v1/sandboxes",
  "/api/v1/ssh-keys",
  "/api/v1/abuse",
  "/api/v1/quota",
];

export interface HearthRateLimitOptions {
  max: number;
  windowMs: number;
  nowFn?: (() => number) | undefined;
}

export function isHearthMutationPath(urlPath: string, method: string): boolean {
  if (!MUTATION_METHODS.has(method.toUpperCase())) {
    return false;
  }
  const qIdx = urlPath.indexOf("?");
  const pathname = qIdx >= 0 ? urlPath.slice(0, qIdx) : urlPath;
  return HEARTH_MUTATION_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * In-memory per-user/per-session sliding-window rate limiter for Hearth mutation endpoints.
 * Bounds memory by pruning expired timestamps and evicting idle buckets.
 */
export function createHearthMutationRateLimitHook(opts: HearthRateLimitOptions) {
  const max = Math.max(1, opts.max);
  const windowMs = Math.max(1_000, opts.windowMs);
  const nowFn = opts.nowFn ?? Date.now;
  const buckets = new Map<string, number[]>();
  const maxBuckets = 10_000;

  function pruneIfNeeded(now: number): void {
    if (buckets.size < maxBuckets) {
      return;
    }
    const cutoff = now - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const recent = timestamps.filter((t) => t > cutoff);
      if (recent.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, recent);
      }
    }
  }

  return async function hearthMutationRateLimit(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    if (!isHearthMutationPath(request.url, request.method)) {
      return;
    }

    const now = nowFn();
    const cutoff = now - windowMs;
    pruneIfNeeded(now);

    const sessionToken = request.cookies[SESSION_COOKIE];
    const bucketKey = request.user?.id
      ? `user:${request.user.id}`
      : sessionToken
        ? `sess:${hashToken(sessionToken).slice(0, 24)}`
        : `ip:${request.ip}`;

    const existing = buckets.get(bucketKey) ?? [];
    const recent = existing.filter((t) => t > cutoff);

    if (recent.length >= max) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      reply.header("Retry-After", String(retryAfterSeconds));
      return reply.status(429).send({
        error: {
          code: "RATE_LIMITED",
          message: "Too many mutation requests; please retry shortly",
          requestId: request.id,
          retryAfterSeconds,
        },
      });
    }

    recent.push(now);
    buckets.set(bucketKey, recent);
  };
}
