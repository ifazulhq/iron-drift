# IRON DRIFT

**SURVIVE. DESTROY. DOMINATE.**

Realistic 3D multiplayer vehicular arena combat built for desktop and mobile browsers.

---

## Status

- **Current Phase:** `PHASE 0 — Foundation and Architecture`
- **Authoritative Spec:** [docs/MASTER_SPEC.md](docs/MASTER_SPEC.md)
- **Mandatory Roadmap:** [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md)
- **Progress Tracker:** [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)

## Tech Stack

- **Client:** PlayCanvas Engine, TypeScript, Vite, WebGL 2 baseline
- **Server:** Node.js, TypeScript, Colyseus 0.16 (`@colyseus/core`, `@colyseus/ws-transport`, `@colyseus/schema`)
- **Database:** PostgreSQL + Prisma ORM
- **Monorepo:** pnpm workspaces, strict TypeScript, ESLint, Vitest

## Repository Structure

```text
iron-drift/
  apps/
    web/            # PlayCanvas client (Vite + TypeScript)
    server/         # Authoritative Colyseus 0.16 server
  packages/
    shared/         # Shared constants, types, vehicle configs, future sim logic
    ui/             # Shared UI theme tokens and components
    assets/         # Asset manifest and pipeline metadata
  database/
    prisma/         # Prisma schema and migrations
  tests/            # Unit, integration, multiplayer, and performance tests
  docs/             # Specs, roadmap, architecture, protocol, and status docs
```

## Getting Started

1. **Prerequisites:** Node.js `>= 20.11`, `pnpm` (or `corepack pnpm`), and PostgreSQL (for database migrations in later phases).
2. **Environment:** Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
   Never commit `.env` or real secrets.
3. **Install dependencies:**
   ```powershell
   corepack pnpm install
   ```
4. **Build shared packages:**
   ```powershell
   corepack pnpm run build:packages
   ```
5. **Run development servers:**
   ```powershell
   corepack pnpm run dev
   ```
   Or individually:
   - Client: `corepack pnpm run dev:web` (`http://localhost:5173`)
   - Server: `corepack pnpm run dev:server` (`http://localhost:2567`, health at `/health`)

## Scripts

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start shared watch, Colyseus server, and PlayCanvas web client |
| `pnpm run dev:web` | Start Vite dev server for `apps/web` |
| `pnpm run dev:server` | Start Colyseus server with `tsx watch` |
| `pnpm run build` | Build packages, server, and web client for production |
| `pnpm run typecheck` | Run strict TypeScript checks across the workspace |
| `pnpm run lint` | Run ESLint across the repository |
| `pnpm test` | Run Vitest automated tests |
| `pnpm run db:validate` | Validate Prisma schema |
| `pnpm run db:generate` | Generate Prisma Client |
| `pnpm run db:migrate:dev` | Run Prisma migrations in development |
| `pnpm run db:migrate:deploy` | Apply Prisma migrations in production |

## Verification Gate

Before any phase is marked complete, typecheck, lint, relevant automated tests, production builds, and runtime verification must all pass and be recorded in [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).
