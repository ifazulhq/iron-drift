# IRON DRIFT — System Architecture

## Overview

IRON DRIFT is organized as a **pnpm workspace monorepo** enforcing strict separation between shared simulation definitions, client rendering, and authoritative server logic.

```text
+-------------------------------------------------------------------+
|                        packages/shared                            |
|  Constants • Types • Vehicle Configs • (Future) Physics/Combat    |
+------------------------------+------------------------------------+
                               |
              +----------------+----------------+
              |                                 |
              v                                 v
+---------------------------+     +---------------------------------+
|        apps/web           |     |          apps/server            |
|  PlayCanvas (WebGL 2)     |<===>|  Node.js + Colyseus 0.16        |
|  Vite + TypeScript        | WS  |  Express HTTP (/health, /api)   |
|  packages/ui              | HTTP|  Prisma ORM -> PostgreSQL       |
|  packages/assets          |     |  30 Hz sim / 20 Hz state sync   |
+---------------------------+     +---------------------------------+
```

## Workspace Packages

| Package | Path | Responsibility |
| --- | --- | --- |
| `@iron-drift/shared` | `packages/shared` | Pure TypeScript types, constants, vehicle configs, and future deterministic simulation modules imported by both client and server. Zero DOM/Node dependencies. |
| `@iron-drift/ui` | `packages/ui` | Design tokens, theme constants, and shared UI abstractions matching the Industrial Combat palette. |
| `@iron-drift/assets` | `packages/assets` | Asset manifest definitions and future pipeline metadata. |
| `@iron-drift/web` | `apps/web` | PlayCanvas 3D client, input handling, prediction/interpolation, audio, HUD, and overlays. |
| `@iron-drift/server` | `apps/server` | Authoritative Colyseus 0.16 multiplayer server, HTTP health/API endpoints, and database persistence layer. |

## Authority & Security Boundary

- **Single source of truth:** The Colyseus server owns simulation ticks (30 Hz), state broadcasting (20 Hz), combat damage, pickups, scoring, respawns, and match lifecycle.
- **Client role:** Renders 3D visuals via PlayCanvas (WebGL 2 baseline), collects input, and will run local prediction + reconciliation + remote interpolation starting in Phase 4.
- **Environment isolation:** Database credentials and `SESSION_SECRET` are strictly server-only. Only `VITE_*` variables are exposed to the client bundle.

## Database Architecture

- PostgreSQL managed via Prisma ORM (`database/prisma/schema.prisma`).
- Phase 0 establishes the schema foundation and migration workflow (`Player` seed model).
- Full identity, inventory, match history, leaderboard, and progression models are scheduled for Phase 7 and Phase 9.
- Physics ticks are **never** written to PostgreSQL; only completed match outcomes and progression updates are persisted transactionally.

## Version Pinning Strategy

All core dependencies (`playcanvas`, `colyseus`, `@colyseus/core`, `@colyseus/ws-transport`, `@colyseus/schema`, `colyseus.js`, `prisma`, `typescript`, `vite`, `eslint`, `vitest`) are pinned to exact versions and locked via `pnpm-lock.yaml`.
