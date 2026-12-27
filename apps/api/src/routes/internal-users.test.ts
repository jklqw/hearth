import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { FastifyInstance } from "fastify";
import { PrismaClient } from "@prisma/client";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { loadEnv } from "../config/env.js";

const SERVICE_TOKEN = "hearth-drive-sync-token-99887766";

describe("Unified Hearth <-> Drive account sync", () => {
  let prisma: PrismaClient;
  let redis: Redis;
  let app: FastifyInstance;
  let fakeDrive: Server;
  const driveSyncCalls: Array<{ auth: string | undefined; body: Record<string, unknown> }> = [];
  const createdEmails: string[] = [];

  beforeAll(async () => {
    fakeDrive = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        if (req.url === "/v1/users/sync" && req.method === "POST") {
          driveSyncCalls.push({
            auth: req.headers.authorization,
            body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>,
          });
          res.writeHead(201, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ id: "drv_1", created: true }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });
    await new Promise<void>((resolve) => fakeDrive.listen(0, "127.0.0.1", resolve));
    const drivePort = (fakeDrive.address() as { port: number }).port;

    const env = loadEnv({
      ...process.env,
      DRIVE_API_URL: `http://127.0.0.1:${drivePort}`,
      DRIVE_SERVICE_TOKEN: SERVICE_TOKEN,
    });
    prisma = new PrismaClient();
    redis = new Redis(env.REDIS_URL);
    app = await buildApp({ env, prisma, redis });
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({ where: { emailNorm: { in: createdEmails } } });
      const ids = users.map((u) => u.id);
      if (ids.length > 0) {
        await prisma.auditEvent.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    }
    await app.close();
    await new Promise<void>((resolve) => fakeDrive.close(() => resolve()));
    await prisma.$disconnect();
    redis.disconnect();
  });

  it("syncs Drive -> Hearth on /internal/users/sync (fail-closed) and Hearth -> Drive on register/login", async () => {
    const email1 = `sync-d2h-${randomUUID().slice(0, 8)}@platform.local`;
    createdEmails.push(email1.toLowerCase());

    // Fail-closed auth
    const noAuth = await app.inject({
      method: "POST",
      url: "/internal/users/sync",
      payload: { email: email1, displayName: "D2H User", password: "Str0ng!Password123" },
    });
    expect(noAuth.statusCode).toBe(401);

    const badAuth = await app.inject({
      method: "POST",
      url: "/internal/users/sync",
      headers: { authorization: "Bearer wrong" },
      payload: { email: email1, displayName: "D2H User", password: "Str0ng!Password123" },
    });
    expect(badAuth.statusCode).toBe(401);

    // Valid token creates user with default start entitlement
    const created = await app.inject({
      method: "POST",
      url: "/internal/users/sync",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
      payload: { email: email1, displayName: "D2H User", password: "Str0ng!Password123" },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().created).toBe(true);

    // Synced user can immediately log into Hearth (which syncs back to Drive)
    const login = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: email1, password: "Str0ng!Password123" },
    });
    expect(login.statusCode).toBe(200);
    expect(driveSyncCalls.some((c) => c.auth === `Bearer ${SERVICE_TOKEN}` && c.body.email === email1)).toBe(true);

    // Audit metadata never leaks password or service token
    const auditRows = await prisma.auditEvent.findMany({
      where: { userId: created.json().id as string },
    });
    const serializedAudit = JSON.stringify(auditRows);
    expect(serializedAudit).not.toContain("Str0ng!Password123");
    expect(serializedAudit).not.toContain(SERVICE_TOKEN);

    // Registering on Hearth automatically syncs to Drive
    const email2 = `sync-h2d-${randomUUID().slice(0, 8)}@platform.local`;
    createdEmails.push(email2.toLowerCase());
    const reg = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: email2, displayName: "H2D User", password: "Str0ng!Password456" },
    });
    expect(reg.statusCode).toBe(201);
    expect(
      driveSyncCalls.some(
        (c) =>
          c.auth === `Bearer ${SERVICE_TOKEN}` &&
          c.body.email === email2 &&
          c.body.full_name === "H2D User" &&
          c.body.password === "Str0ng!Password456",
      ),
    ).toBe(true);
  });
});
