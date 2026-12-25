# Hearth Agent Memory

Read this file first at the start of every session. Keep it <= 80 lines.

## Project Identity
- **Repo:** `hearth` — fork of `jklqw/WIDE` (pnpm monorepo: Next.js 15, Fastify, Prisma/PostgreSQL 16, Redis 7, BullMQ).
- **Source of truth:** `AGENTS.hearth.md` (referenced from root `AGENTS.md`).
- **Active branch:** `phase/h3-sync` (branched from `main` at `13c487c`, tag `phase-h2-done`).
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
- **Phases merged on `main`:** `phase-h0-done` (`8931ff0`), `phase-h2-done` (`13c487c`).
- **Session H7 & H8 complete — Phase H3 (`H026`–`H032`) complete on `phase/h3-sync`:**
  - `H026` `d22a2b9`, `H027` `e626147`, `H028` `013c241`, `H029` `67ae054`, `H030` `1e3a939`, `H031` `ba617f2`, `H032` `fa6d8dc` (`docs/phase-reports/phase-h3.md`).
- Verification: `build` 0, `typecheck` 0, `lint` 0, full `pnpm test` **221/221 passed** (`sync-worker` 58/58, `api` 90/90, `runner` 15/15, `contracts` 29/29, `sandbox` 16/16, `database` 3/3, `strata-client` 3/3, `editor` 1/1, `ssh-gateway` 3/3, `port-proxy` 3/3).
- Open blockers: `B002` (untracked `docs/program/`).
- Next exact step: `Phase H3 merge approval → Phase H4 H033` (`feat(terminal): add wake-on-use WebSocket terminal proxy to Strata PTY`).
