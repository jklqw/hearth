# Hearth Agent Memory

Read this file first at the start of every session. Keep it <= 80 lines.

## Project Identity
- **Repo:** `hearth` — fork of `jklqw/WIDE` (pnpm monorepo: Next.js 15, Fastify, Prisma/PostgreSQL 16, Redis 7, BullMQ).
- **Source of truth:** `AGENTS.hearth.md` (referenced from root `AGENTS.md`).
- **Active branch:** `phase/h5-ui` (branched from `main` at `6b3755e`, tag `phase-h4-done`).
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
- **Phases merged on `main`:** `phase-h0-done` (`8931ff0`), `phase-h2-done` (`13c487c`), `phase-h3-done` (`f2e6b00`), `phase-h4-done` (`6b3755e`).
- **Phase H5 complete (awaiting merge approval):**
  - `hearth` (`phase/h5-ui`): `H041` `db6cfa8`, `H042` `c43e846`, `H043` `c0252fc`, `H044` `bfea607`, `H045` `df6140a`, `H046` `6f0c5c3`, `H047` `c8f2e32`, `H049` `6ff114d` (incl. `docs/phase-reports/phase-h5.md`).
  - `Drive` (`feat/sandboxes-panel`): `H048` `bf8fc22` (`tsc -b && vite build` exit `0`, 2.22s).
- Verification: `env -u NODE_ENV pnpm build` 0 (Next.js 15), `typecheck` 0, `lint` 0, Playwright E2E **1/1 passed** (`3.7s`, headless `/usr/bin/chromium`, `page.route` API interception), Vitest **246/246 passed** across all 10 packages (`api` 96/96 standalone after 5000ms default timeout flake on `phase-h2-lifecycle.test.ts` under parallel load, `sync-worker` 58/58 after 1 timing flake on `phase-h3-sync.test.ts`, `contracts` 33/33, `sandbox` 16/16, `runner` 15/15, `port-proxy` 11/11, `ssh-gateway` 10/10, `database` 3/3, `strata-client` 3/3, `editor` 1/1).
- Note: Always run Next.js 15 builds with `env -u NODE_ENV pnpm build` (`.env` sets `NODE_ENV=development`).
- Open blockers: `B002` (untracked `docs/program/`).
- Next exact step: Merge approval for `hearth` (`phase/h5-ui`) and `Drive` (`feat/sandboxes-panel`) into `main` -> Phase H6 `H050`.
