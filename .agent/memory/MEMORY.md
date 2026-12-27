# Hearth Agent Memory

Read this file first at the start of every session. Keep it <= 80 lines.

## Project Identity
- **Repo:** `hearth` — fork of `jklqw/WIDE` (pnpm monorepo: Next.js 15, Fastify, Prisma/PostgreSQL 16, Redis 7, BullMQ).
- **Source of truth:** `AGENTS.hearth.md` (referenced from root `AGENTS.md`).
- **Active branch:** `phase/h7-admin` (branched from `main` at `53dcd1f`, tag `v0.1.0` / `phase-h6-done`).
- **External engine:** `strata` v0.1.0 consumed strictly via OpenAPI v1.0.0 (`@strata/client` mirrored in `packages/strata-client`) and Contract 1.0 (A.1 Blobs, A.2 Keys, A.3 Hooks). Do not modify Strata internals here.
- **Sibling repo:** `jklqw/Drive` (`main` at `c703f44`, tags `phase-h1-done`, `phase-h5-drive-done`).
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
- **Phases merged on `main`:** `phase-h0-done` (`8931ff0`), `phase-h2-done` (`13c487c`), `phase-h3-done` (`f2e6b00`), `phase-h4-done` (`6b3755e`), `phase-h5-done` (`185c69c`), `phase-h6-done` / `v0.1.0` (`53dcd1f`).
- **Phase H7 complete on `phase/h7-admin` (`H058`–`H063`):**
  - `H058` `9a70291`, `H059` `d4aa7ec`, `H060` `41e64b0`, `H061` `3bb85a1`, `H062` `fa847e6`, `H063` `35e566d`.
- Verification (Phase H7 complete): `env -u NODE_ENV pnpm build` 0 (Next.js 15), `pnpm typecheck` 0, `pnpm lint` 0, `pnpm test` **287/287 passed** (62/62 files, 0 flakes, no manual timeout flags; `api` 132/132 in `8.18s`), Playwright E2E `admin.spec.ts` + `hearth.spec.ts` **3/3 passed (`3.7s`)**, `dangerouslySetInnerHTML` = `NONE`, `git diff main..HEAD -- apps/runner | wc -c` = `0`.
- Note: Always run Next.js 15 builds with `env -u NODE_ENV pnpm build` (`.env` sets `NODE_ENV=development`).
- Open blockers: `B002` (untracked `docs/program/`).
- Next exact step: Human review -> merge `phase/h7-admin` to `main` (do not start `H064` without approval).
