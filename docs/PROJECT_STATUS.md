# IRON DRIFT
## PROJECT STATUS AND DEVELOPMENT TRACKER

**Project:** IRON DRIFT  
**Product Specification:** MASTER_SPEC.md  
**Development Roadmap:** DEVELOPMENT_ROADMAP.md  
**Repository:** https://github.com/ifazulhq/iron-drift  
**Status File:** PROJECT_STATUS.md

---

# 1. PROJECT OVERVIEW

Project: IRON DRIFT

Current development stage: PHASE 1 IMPLEMENTED — ALL AUTOMATED TESTS PASS / PENDING LIVE BROWSER PLAYTEST & USER APPROVAL.

Current phase: PHASE 1 — VEHICLE PHYSICS AND DRIVING.

Overall project status: Phase 0 pushed to GitHub; Phase 1 implemented, unit-tested (14/14 passing), linted, built, and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 1 — VEHICLE PHYSICS AND DRIVING.

## Current Task

All Phase 1 subphases (1.1–1.12) implemented, automated checks passed, and committed/pushed. Awaiting live browser driving check and user approval to begin Phase 2.

## Last Verified Milestone

Phase 1 vehicle physics & driving prototype: shared deterministic simulation (`@iron-drift/shared`), PlayCanvas proving ground scene with procedural Viper/Bruiser/Titan vehicles, spring-arm chase camera, skid mark pool, Web Audio engine/drift/boost/impact SFX, driving HUD, and 11 physics unit tests (14 total passing).

## Current Blockers

1. **Browser visual/playtest verification (BLK-001):** Live Chrome DevTools verification remains unavailable until Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`). You can playtest locally right now via `corepack pnpm --filter @iron-drift/web run dev` and open `http://localhost:5173`.
2. **PostgreSQL live connection:** Deferred to Phase 7 (schema validation & Prisma Client generation already verified in Phase 0).

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 1 completion to proceed to **Phase 2 — The Foundry Pit Arena**.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed to GitHub; visual check pending) |
| 1 | Vehicle Physics and Driving | PENDING VERIFICATION |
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

## PHASE 1 — VEHICLE PHYSICS AND DRIVING

| Task | Description | Status |
|---|---|---|
| 1.1 | Vehicle entity foundation | COMPLETED |
| 1.2 | Vehicle classes (Viper, Bruiser, Titan) | COMPLETED |
| 1.3 | Input system abstraction | COMPLETED |
| 1.4 | Acceleration and braking | COMPLETED |
| 1.5 | Steering | COMPLETED |
| 1.6 | Arcade grip | COMPLETED |
| 1.7 | Drift | COMPLETED |
| 1.8 | Boost | COMPLETED |
| 1.9 | Collision foundation | COMPLETED |
| 1.10 | Chase camera | COMPLETED |
| 1.11 | Vehicle visual & audio feedback | PENDING VERIFICATION |
| 1.12 | Physics unit testing | COMPLETED |

*(Task 1.11 builds cleanly with zero TS/ESLint errors; marked `PENDING VERIFICATION` solely until live browser driving check is confirmed.)*

---

# 5. COMPLETED WORK

### Phase 0 (2026-12-23)
- Monorepo, strict TS, ESLint 9, Vitest, PlayCanvas `2.25.0`, Colyseus `0.16.x`, Prisma `6.19.3`, shared package, env template, scripts, docs, and public GitHub repository `https://github.com/ifazulhq/iron-drift` created and pushed (`6ec5b1a`).

### Phase 1 (2026-12-23)
- **1.1–1.2** (`3f4f912`): Expanded `packages/shared/src/vehicles/index.ts` with exact physical dimensions, mass/handling params, chassis/accent colors, and weapon/camera attachment points for Viper, Bruiser, and Titan; created `packages/shared/src/physics/types.ts`.
- **1.3** (`82f6221`): Added `packages/shared/src/physics/input.ts` (`createEmptyInput`, `sanitizeVehicleInput`, `copyVehicleInput`) and `apps/web/src/controls/InputManager.ts` (keyboard + gamepad + external touch-ready injection).
- **1.4–1.8** (`49e279e`): Implemented zero-allocation fixed-timestep simulation in `packages/shared/src/physics/vehicleSimulation.ts` covering acceleration curve, braking/reverse, speed-sensitive steering, arcade grip (`6.0` vs `1.4`), drift (`1.35x` yaw, `±20°` rear visual yaw, `+25/s` boost strictly above `15 m/s`), and boost (`-35/s`, `1.8x` accel, boost speed cap).
- **1.9** (`e4df04d`): Implemented `packages/shared/src/physics/collision.ts` (`resolveArenaBounds`, `resolveStaticObstacle`, `resolveVehicleCollision` with inverse-mass knockback, `CollisionCooldownTracker`, and `calculateRamDamage` helper ready for Phase 3).
- **1.10–1.11** (`9ab0e59` + scene commit): Built `ChaseCamera.ts` (spring-arm, dynamic `60° → 72°` boost FOV, obstacle/wall pullback avoidance, decaying impact shake), `VehicleVisual.ts` (procedural Viper, Bruiser, Titan PBR hierarchies, articulated wheels, attachment nodes, exhaust flames, brake lights, underglow), `SkidMarkPool.ts` (180-slot ring buffer pool), `VehicleAudio.ts` (procedural Web Audio engine, drift screech, boost turbine, impact thud), `DrivingTestScene.ts` (proving ground with 4 pillars, barrier, walls, 2 parked dummy vehicles for ram/knockback testing), and driving HUD (`index.html`, `styles.css`, `main.ts`).
- **1.12**: Added `tests/unit/vehiclePhysics.test.ts` (11 tests covering all physics & collision invariants, including 10,000-step stability). All 14 workspace unit tests pass.

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Client (`apps/web`)
- PlayCanvas `2.25.0` driving `DrivingTestScene` with decoupled `1/60s` fixed-step physics accumulator.
- Active vehicle hot-swap (`1` Viper, `2` Bruiser, `3` Titan), Reset (`R`), Mute (`M`).
- Note: `apps/web/src/engine/bootstrap.ts` remains from Phase 0 (unused by `main.ts`, superseded by `DrivingTestScene`).

## Server (`apps/server`)
- Unchanged in Phase 1; verified Colyseus `0.16` server ready to import `@iron-drift/shared` physics in Phase 4.

## Shared Package (`packages/shared`)
- Exports deterministic vehicle configs, input sanitization, fixed-step simulation, and collision resolution used directly by client (and ready for server authority in Phase 4).

---

# 7. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Phase 0 checks (all) | PASS | See Phase 0 history (`6ec5b1a`) |
| `shared` build & typecheck | PASS | 0 errors |
| `web` Vite build | PASS | 1,447 modules, `2,173.22 kB` raw / `565.23 kB` gzip (8.88s) |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects passed, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |
| Unit tests (`tests/unit/shared.test.ts`) | PASS | 3/3 passed (6ms) |
| Unit tests (`tests/unit/vehiclePhysics.test.ts`) | PASS | 11/11 passed (42ms) |
| Live browser playtest | PENDING | Requires local browser open or Chrome remote debugging enabled |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001 (Phase 0):** Umbrella `colyseus@0.16.5` pulled exotic `uWebSockets.js` — resolved by using `@colyseus/core`, `@colyseus/ws-transport`, and `@colyseus/schema` directly.
- **ISSUE-002 (Phase 0):** `@colyseus/schema` empty state under `ES2022` — resolved with `useDefineForClassFields: false` in `apps/server/tsconfig.json`.
- **ISSUE-003 (Phase 0):** `prisma generate` root `@prisma/client` lookup — resolved by adding pinned `@prisma/client@6.19.3` to root `package.json`.
- **ISSUE-004 (Phase 1):** ESLint `prefer-const` on `dx`/`dz` in `packages/shared/src/physics/collision.ts` — changed to `const`, re-verified lint cleanly (0 errors).

### Open Blockers / Limitations
- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001..005:** Recorded in Phase 0.
- **ADR-006 (2026-12-23):** Standardize PlayCanvas Y-up vehicle basis (`yaw = 0` faces `-Z`, `+yaw` turns left CCW around `+Y`) across `@iron-drift/shared`, `VehicleVisual`, and `ChaseCamera`.
- **ADR-007 (2026-12-23):** Isolate all vehicle physics & collision math in zero-allocation pure TypeScript modules inside `packages/shared/src/physics/` so Phase 4 server-authoritative simulation and client prediction execute identical code.
- **ADR-008 (2026-12-23):** Use fixed-size entity pooling (`SkidMarkPool`) for skid marks and preallocated `SimulationScratch` / `pc.Vec3` objects in update loops to eliminate GC spikes.

---

# 10. PERFORMANCE RECORD

- Client production bundle (Phase 1 proving ground): `2,173.22 kB` raw (`565.23 kB` gzip).
- Runtime FPS benchmarking pending interactive browser session.

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phase 0:** Foundation, monorepo, PlayCanvas, Colyseus 0.16, Prisma, docs, GitHub repo created & pushed (`6ec5b1a`).
- **2026-12-23 — Phase 1:** Vehicle physics & driving prototype implemented across subphases 1.1–1.12 with per-subphase commits and pushes to `origin/main`.

---

# 12. PHASE COMPLETION RECORD

- **Phase 0:** Verified (except automated browser screenshot) and pushed to `origin/main`.
- **Phase 1:** Automated build, typecheck, ESLint, and 14/14 unit tests **PASS**. Ready for user playtest and approval to start Phase 2.

---

# 13. NEXT ACTION

1. Playtest Phase 1 locally (`corepack pnpm --filter @iron-drift/web run dev` → `http://localhost:5173`) and try driving, drifting, boosting, switching classes (`1`/`2`/`3`), and ramming the dummy vehicles.
2. Approve Phase 1 to begin **Phase 2 — The Foundry Pit Arena**.
