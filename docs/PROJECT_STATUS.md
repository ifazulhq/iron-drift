# IRON DRIFT
## PROJECT STATUS AND DEVELOPMENT TRACKER

**Project:** IRON DRIFT  
**Product Specification:** MASTER_SPEC.md  
**Development Roadmap:** DEVELOPMENT_ROADMAP.md  
**Status File:** PROJECT_STATUS.md

---

# 1. PROJECT OVERVIEW

Project: IRON DRIFT

Current development stage: PHASE 0 IMPLEMENTED — PENDING VISUAL BROWSER VERIFICATION & USER APPROVAL.

Current phase: PHASE 0 — FOUNDATION AND ARCHITECTURE.

Overall project status: PHASE 0 PENDING VERIFICATION (browser remote debugging unavailable) / READY FOR REVIEW.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 0 — FOUNDATION AND ARCHITECTURE.

## Current Task

Phase 0 complete except live Chrome DevTools visual verification (`DevToolsActivePort` unavailable) and GitHub remote repository creation (`gh` CLI not installed).

## Last Verified Milestone

Phase 0 build, typecheck, ESLint, Vitest unit tests, Prisma schema validate/generate, HTTP `/health` & `/api/meta`, CORS check, and Colyseus 0.16 WebSocket room state sync (`foundation` room).

## Current Blockers

1. **Browser visual verification:** Chrome remote debugging is not active (`ENOENT` on `AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). PlayCanvas WebGL2 canvas rendering and overlay badge must be visually confirmed once Chrome debugging is enabled or by opening `http://localhost:5173`.
2. **GitHub remote repo creation:** `gh` CLI is not installed on this machine. Local git repository is initialized on `main` and Phase 0 is committed locally; remote creation and push await `gh` / GitHub plugin setup or a provided remote URL.
3. **PostgreSQL live connection:** Not yet tested against a running PostgreSQL instance (`databaseConfigured: false` expected when `.env` is absent). Schema validation and Prisma Client generation both passed.

## Known Bugs

None open. (One Phase 0 issue discovered and fixed during smoke testing — see Section 8.)

## Pending User Approval

Approval to mark Phase 0 complete (after browser visual verification) and begin Phase 1 — Vehicle Physics and Driving.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | PENDING VERIFICATION |
| 1 | Vehicle Physics and Driving | BLOCKED |
| 2 | The Foundry Pit Arena | BLOCKED |
| 3 | Combat and Weapon Systems | BLOCKED |
| 4 | Authoritative Multiplayer | BLOCKED |
| 5 | Match Lifecycle and Game Modes | BLOCKED |
| 6 | Desktop and Mobile Interface | BLOCKED |
| 7 | Guest Accounts and Persistence | BLOCKED |
| 8 | Main Menu and Garage | BLOCKED |
| 9 | Progression and Achievements | BLOCKED |
| 10 | Social and Competitive Multiplayer | BLOCKED |
| 11 | Content Expansion | BLOCKED |
| 12 | Production Hardening and Launch | BLOCKED |

---

# 4. CURRENT PHASE TASK TRACKER

## PHASE 0 — FOUNDATION AND ARCHITECTURE

| Task | Description | Status |
|---|---|---|
| 0.1 | Workspace inspection | COMPLETED |
| 0.2 | Monorepo initialization | COMPLETED |
| 0.3 | TypeScript configuration | COMPLETED |
| 0.4 | PlayCanvas client initialization | PENDING VERIFICATION |
| 0.5 | Colyseus server initialization | COMPLETED |
| 0.6 | Shared package configuration | COMPLETED |
| 0.7 | PostgreSQL and Prisma foundation | COMPLETED |
| 0.8 | Environment configuration | COMPLETED |
| 0.9 | Development scripts | COMPLETED |
| 0.10 | Documentation | COMPLETED |

*(Task 0.4 builds cleanly and serves `#game-canvas` with HTTP 200; marked `PENDING VERIFICATION` solely because live Chrome visual inspection was blocked by missing `DevToolsActivePort`.)*

---

# 5. COMPLETED WORK

- **Phase 0 / 0.1** (2026-12-23): Inspected workspace (`docs/MASTER_SPEC.md`, `docs/DEVELOPMENT_ROADMAP.md`, `docs/PROJECT_STATUS.md`). Confirmed tools: Node.js `v24.18.0`, npm `11.16.0`, Corepack `0.35.0` (pnpm `12.21.0` cached), git `2.55.0.windows.2`, Docker CLI present; `pnpm` not on global PATH (accessible via `corepack pnpm`), `gh` CLI not installed.
- **Phase 0 / 0.2** (2026-12-23): Initialized git repository (`main` branch) and pnpm workspace monorepo (`apps/web`, `apps/server`, `packages/shared`, `packages/ui`, `packages/assets`, `database/prisma/migrations`, `tests/{unit,integration,multiplayer,performance}`).
- **Phase 0 / 0.3** (2026-12-23): Configured strict TypeScript (`tsconfig.base.json`, root `tsconfig.json`, per-package `tsconfig.json`), ESLint 9 flat config (`eslint.config.mjs`), and Vitest (`vitest.config.ts`). Added `useDefineForClassFields: false` in `apps/server/tsconfig.json` for `@colyseus/schema` decorators.
- **Phase 0 / 0.4** (2026-12-23): Installed `playcanvas@2.25.0`, `colyseus.js@0.16.22`, and `vite@6.4.6` in `apps/web`. Built PlayCanvas WebGL 2 foundation scene (`apps/web/src/engine/bootstrap.ts`), HTML shell (`apps/web/index.html`), industrial CSS overlay (`apps/web/src/styles.css`), and health-check integration (`apps/web/src/main.ts`). Production Vite build succeeded (`dist/assets/index-BAxILipx.js`, 555.19 kB gzip).
- **Phase 0 / 0.5** (2026-12-23): Installed `@colyseus/core@0.16.26`, `@colyseus/ws-transport@0.16.5`, `@colyseus/schema@3.0.76`, `express@4.22.3`, `cors@2.8.6`, and `dotenv@16.6.1` in `apps/server`. Implemented `FoundationRoom`, `/health`, `/api/meta`, and graceful shutdown in `apps/server/src/index.ts`. Verified HTTP endpoints, CORS headers, and Colyseus 0.16 WebSocket state sync.
- **Phase 0 / 0.6** (2026-12-23): Built `@iron-drift/shared` with `VEHICLE_CONFIGS` (Viper, Bruiser, Titan), `MATCH_CONSTANTS`, `NETWORK_CONSTANTS`, `PHYSICS_CONSTANTS`, `ARENA_CONSTANTS`, `COLOR_PALETTE`, and TypeScript types. Wired imports into `@iron-drift/ui`, `@iron-drift/web`, and `@iron-drift/server`. Unit tests pass (`tests/unit/shared.test.ts`).
- **Phase 0 / 0.7** (2026-12-23): Configured Prisma `6.19.3` (`database/prisma/schema.prisma`) with minimal `Player` seed model. Both `prisma validate` and `prisma generate` succeeded cleanly (output: `database/prisma/generated/client`, gitignored).
- **Phase 0 / 0.8** (2026-12-23): Created `.env.example` clearly separating server-only (`DATABASE_URL`, `SESSION_SECRET`, `SERVER_*`) and client-safe (`VITE_*`) variables, and `.gitignore` protecting `.env` and build artifacts.
- **Phase 0 / 0.9** (2026-12-23): Added root scripts for `dev`, `dev:web`, `dev:server`, `build`, `build:packages`, `build:web`, `build:server`, `typecheck`, `lint`, `test`, `test:watch`, and Prisma `db:*` commands.
- **Phase 0 / 0.10** (2026-12-23): Created `README.md`, `docs/ARCHITECTURE.md`, `docs/GAME_DESIGN.md`, `docs/NETWORK_PROTOCOL.md`, `docs/DATABASE_SCHEMA.md`, `docs/ROADMAP.md`, and updated `docs/PROJECT_STATUS.md`.

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Client (`apps/web`)
- Status: Initialized and production build passing; live browser visual inspection pending.
- Framework: PlayCanvas `2.25.0` (WebGL 2 baseline, WebGPU disabled by default).
- Build system: Vite `6.4.6`.
- Network SDK: `colyseus.js@0.16.22`.

## Server (`apps/server`)
- Status: Initialized, verified HTTP + WebSocket room state sync.
- Framework: `@colyseus/core@0.16.26`, `@colyseus/ws-transport@0.16.5`, `@colyseus/schema@3.0.76`.
- HTTP: Express `4.22.3`, CORS `2.8.6`, dotenv `16.6.1`.
- Runtime: Node.js `v24.18.0`.

## Shared Package (`packages/shared`)
- Status: Built and imported by `@iron-drift/ui`, `@iron-drift/web`, and `@iron-drift/server`.

## UI & Assets (`packages/ui`, `packages/assets`)
- Status: Foundational theme tokens and asset manifest interface built.

## Database (`database/prisma`)
- Status: Foundation schema valid; Prisma Client `6.19.3` generated. No migrations applied yet (requires live PostgreSQL).

## PWA
- Status: Not started (scheduled in later phase).

## Deployment
- Status: Not configured (scheduled for Phase 12).

---

# 7. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Client Vite build | PASS | `vite build` transformed 1437 modules, built in 8.40s |
| Client dev HTTP check | PASS | `GET http://localhost:5173/` → `200`, contains `game-canvas` |
| Server build | PASS | `tsc -b` succeeded with 0 errors |
| Server `/health` endpoint | PASS | `200` JSON: `status: "ok"`, `simulationHz: 30`, `stateSyncHz: 20` |
| Server `/api/meta` endpoint | PASS | `200` JSON: `arena: "THE FOUNDRY PIT"`, `vehicles: ["viper","bruiser","titan"]` |
| Server CORS header check | PASS | `Access-Control-Allow-Origin: http://localhost:5173` |
| Colyseus 0.16 WS room sync | PASS (after fix) | Joined `foundation` room; received `{ phase: 'WAITING', arena: 'THE FOUNDRY PIT', maxPlayers: 6 }` |
| Shared imports & builds | PASS | `shared`, `ui`, `assets` built and imported across client/server |
| TypeScript check (`-r typecheck`) | PASS | All 5 workspace projects passed with 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |
| Unit tests (`vitest run`) | PASS | 1 file passed, 3/3 tests passed (`tests/unit/shared.test.ts`) |
| Prisma schema validate | PASS | Schema valid |
| Prisma client generate | PASS | Generated v6.19.3 in 193ms to `database/prisma/generated/client` |
| Browser visual verification | BLOCKED | Chrome `DevToolsActivePort` not found; remote debugging not enabled |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001 (Resolved):** `pnpm install` failed with `ERR_PNPM_EXOTIC_SUBDEP` (`uWebSockets.js` via git repo) due to umbrella `colyseus@0.16.5` peer dependency `@colyseus/uwebsockets-transport`.
  - **Fix:** Removed unused umbrella `colyseus` package from `apps/server/package.json` and kept explicit `@colyseus/core@0.16.26`, `@colyseus/ws-transport@0.16.5`, and `@colyseus/schema@3.0.76`.
  - **Verification:** `corepack pnpm install` succeeded cleanly with 312 packages.
- **ISSUE-002 (Resolved):** `colyseus.js@0.16.22` joined `foundation` room but received `{ phase: undefined, arena: undefined, maxPlayers: undefined }` (`toJSON()` returned `{}`).
  - **Root cause:** `tsconfig.base.json` sets `"target": "ES2022"`, which defaults `useDefineForClassFields` to `true`, interfering with `@colyseus/schema` `@type` decorators.
  - **Fix:** Added `"useDefineForClassFields": false` to `apps/server/tsconfig.json`.
  - **Verification:** Rebuilt server and re-ran WebSocket smoke test; received `{ phase: 'WAITING', arena: 'THE FOUNDRY PIT', maxPlayers: 6 }`.
- **ISSUE-003 (Resolved):** `prisma generate` attempted to execute `pnpm add @prisma/client@6.19.3` because `@prisma/client` was only installed in `apps/server`, not visible from `database/prisma/schema.prisma`.
  - **Fix:** Added pinned `"@prisma/client": "6.19.3"` to root `package.json` dependencies.
  - **Verification:** `corepack pnpm run db:generate` succeeded cleanly in 193ms.

### Open Blockers / Limitations
- **BLK-001:** Live Chrome browser visual check could not run because `DevToolsActivePort` was missing.
- **BLK-002:** GitHub CLI (`gh`) is not installed; remote repo creation and push are pending.
- **Note:** On machines where `pnpm` is not installed globally on `PATH`, run commands via `corepack pnpm` instead of bare `pnpm` inside chained root scripts (or install/enable `pnpm` globally).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001 (2026-12-23):** Use `@colyseus/core@0.16.26`, `@colyseus/ws-transport@0.16.5`, `@colyseus/schema@3.0.76`, and `colyseus.js@0.16.22` directly instead of umbrella `colyseus@0.16.5`. Reason: avoids exotic git subdependency `uWebSockets.js` blocked by pnpm 12 supply-chain policy and improves Windows compatibility.
- **ADR-002 (2026-12-23):** Set `"useDefineForClassFields": false` in `apps/server/tsconfig.json`. Reason: required for `@colyseus/schema` v3 `@type` property decorators when targeting `ES2022`.
- **ADR-003 (2026-12-23):** Keep `database/prisma/schema.prisma` minimal in Phase 0 (`Player` seed model) and defer full progression/match models to Phase 7 & 9 as specified in `DEVELOPMENT_ROADMAP.md`.
- **ADR-004 (2026-12-23):** Pin all dependency versions strictly and commit `pnpm-lock.yaml`.
- **ADR-005 (2026-12-23):** Maintain `docs/PROJECT_STATUS.md` as the single authoritative status tracker (avoiding a duplicate root file that could drift out of sync).

---

# 10. PERFORMANCE RECORD

No runtime frame-time or load benchmarks measured yet (scheduled starting Phase 1 / Phase 12).
- Client production bundle (Phase 0 smoke scene): `2,140.30 kB` raw (`555.19 kB` gzip) due to PlayCanvas engine baseline.

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phase 0 (Foundation and Architecture):** Inspected workspace and environment, initialized git + pnpm monorepo, configured strict TypeScript/ESLint/Vitest, pinned and installed PlayCanvas `2.25.0`, Colyseus `0.16.x`, Prisma `6.19.3`, built `@iron-drift/shared`, `@iron-drift/ui`, `@iron-drift/assets`, `apps/web`, and `apps/server`, validated Prisma schema + generated client, resolved Colyseus `uWebSockets.js` and `useDefineForClassFields` issues, verified builds/typecheck/lint/unit tests/HTTP health/CORS/WS state sync, wrote Phase 0 docs, and prepared initial commit.

---

# 12. PHASE COMPLETION RECORD

- **Phase 0 — Foundation and Architecture:** Implementation complete; automated build, typecheck, lint, unit tests, Prisma validate/generate, HTTP health/meta/CORS, and Colyseus 0.16 WS state sync all **PASS**. Pending live browser visual inspection (BLK-001), GitHub remote creation (BLK-002), and explicit user approval before starting Phase 1.

---

# 13. NEXT ACTION

1. Visually confirm the PlayCanvas foundation scene at `http://localhost:5173` (with `apps/server` running on `2567`).
2. Connect GitHub (`gh` CLI or GitHub plugin) so the repository can be created and pushed.
3. Approve Phase 0 completion to begin **Phase 1 — Vehicle Physics and Driving**.
