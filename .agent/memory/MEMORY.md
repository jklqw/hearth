# Hearth Agent Memory

Read this file first at the start of every session. Keep it <= 80 lines.

## Project Identity
- **Repo:** `hearth` — fork of `jklqw/WIDE` (pnpm monorepo: Next.js 15, Fastify, Prisma/PostgreSQL 16, Redis 7, BullMQ).
- **Source of truth:** `AGENTS.hearth.md` (referenced from root `AGENTS.md`).
- **Active branch:** `phase/h6-release` (branched from `main` at `185c69c`, tag `phase-h5-done`).
- **External engine:** `strata` v0.1.0 consumed strictly via OpenAPI v1.0.0 (`@strata/client` mirrored in `packages/strata-client`) and Contract 1.0 (A.1 Blobs, A.2 Keys, A.3 Hooks). Do not modify Strata internals here.
- **Sibling repo:** `jklqw/Drive` (branch `feat/sandbox-namespaces`, Phase H1).
- **Preserved WIDE runner:** `apps/runner` stays **untouched** for ephemeral single-file "Run" jobs. `apps/api` must never depend on `dockerode` or the Docker socket.

## Environment Facts (Verified 2026-12-25)
- OS: Linux x86_64.
- Node: `v24.20.0` (`package.json` requires `>=20.18.0`; spec notes v22 baseline).
- pnpm: `10.34.9` (installed at `/home/vbnm/.local/share/pnpm/bin/pnpm`; store `/home/vbnm/.local/share/pnpm/store/v11`).
- `.npmrc`: pinned to `registry=https://registry.npmmirror.com` (`registry.npmjs.org` unreachable — keep intact).
- Docker CLI: `29.9.2`, Docker Compose `v5.8.0` (daemon socket `unix:///run/kiri/docker.sock` currently absent).
- Podman: `5.8.10` rootless (cached images: `ubuntu:24.04`, `ubuntu:26.04`, `archlinux:latest`; no `postgres:16-alpine` cached; socket inactive).
- Host DB/Redis: **LIVE** on `127.0.0.1:5432` and `127.0.0.1:6379` (verified 2026-12-25 during Session H5; `.env` present).
- Strata client source on disk: `../strata/clients/ts` (`@strata/client` v0.1.0, OpenAPI `1.0.0`).
- Vitest note: use `Buffer.compare` instead of `toEqual` on multi-MB buffers.

## Non-Negotiable Constraints
- One Plan ID (`H001`-`H069`) per commit with `Plan-Commit: Hxxx` and `Verified:` footers; update `.agent/memory/PROGRESS.md` in the same commit.
- Never fold security controls into feature commits.
- Quota ladder: 80% warning -> 95% notification -> 100% soft-block (never auto-delete user data).
- Never commit `.env`, keys, tokens, or local data. Never merge, push, or tag without human approval.
- Never weaken tests or claim a command passed unless executed in the current session.

## Current Status
- **Phases merged on `main`:** `phase-h0-done` (`8931ff0`), `phase-h2-done` (`13c487c`), `phase-h3-done` (`f2e6b00`), `phase-h4-done` (`6b3755e`), `phase-h5-done` (`185c69c`).
- **Session H13 complete (`H050`–`H053` on `phase/h6-release`):**
  - `H050` `9f44cf0` (abuse policy handler + routes), `H051` `a659375` (redaction + audit + `RedisDeliveryReplayGuard`), `H052` `3b46278` (CSP + cookie isolation + CSRF + per-user rate limit), `H053` `ed8c29f` (Prometheus metrics + `/healthz` `/readyz` `/metrics` across all 4 services), plus `phase-h2-lifecycle.test.ts` unique `delivery_id` fix for live Redis replay window.
- Verification (`HEAD` on `phase/h6-release`): `env -u NODE_ENV pnpm build` 0 (Next.js 15), `pnpm typecheck` 0, `pnpm lint` 0, full `pnpm test` **263/263 passed** (56/56 files, 0 flakes, live Postgres 16 + Redis 7: `api` 108/108, `sync-worker` 60/60, `contracts` 34/34, `sandbox` 16/16, `runner` 15/15, `port-proxy` 12/12, `ssh-gateway` 11/11, `database` 3/3, `strata-client` 3/3, `editor` 1/1).
- Note: Always run Next.js 15 builds with `env -u NODE_ENV pnpm build` (`.env` sets `NODE_ENV=development`).
- Open blockers: `B002` (untracked `docs/program/`).
- Next exact step: `H054` — `feat(deploy): add production Docker Compose / systemd deployment and reverse-proxy config` (Session H14: `H054`–`H057`).
