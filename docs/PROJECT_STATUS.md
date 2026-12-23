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

Current development stage: PHASE 2 IMPLEMENTED — ALL AUTOMATED TESTS PASS (21/21) / PENDING LIVE BROWSER PLAYTEST & USER APPROVAL.

Current phase: PHASE 2 — THE FOUNDRY PIT ARENA.

Overall project status: Phases 0 & 1 pushed to GitHub; Phase 2 implemented across all subphases (2.1–2.10), verified by unit tests/typecheck/lint/build, and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 2 — THE FOUNDRY PIT ARENA.

## Current Task

All Phase 2 subphases (2.1–2.10) implemented, verified via automated checks, and committed/pushed to `origin/main`. Awaiting live browser walkthrough and user approval to begin Phase 3.

## Last Verified Milestone

THE FOUNDRY PIT (`140m × 140m` octagonal industrial combat arena) with exact shared collision geometry, 30m central platform (`2.5m` elevated), 4 sloped ramps, 4 symmetric L-shaped bunkers, east/west boost pads, 45s furnace hazard cycle (`31s idle -> 4s warning -> 10s active @ 30 DPS`), 6 safe spawn points, 8 pickup pads, overhead bridge cranes, pooled steam vents, distance LOD culling, and 7 new arena unit tests (21/21 passing total).

## Current Blockers

1. **Browser visual/playtest verification (BLK-001):** Live Chrome DevTools inspection remains unavailable until Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`). You can drive The Foundry Pit locally via `corepack pnpm --filter @iron-drift/web run dev` (`http://localhost:5173`).
2. **PostgreSQL live connection:** Deferred to Phase 7.

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 2 completion to begin **Phase 3 — Combat and Weapon Systems**.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed to GitHub) |
| 1 | Vehicle Physics and Driving | COMPLETED (approved by user, pushed to GitHub) |
| 2 | The Foundry Pit Arena | PENDING VERIFICATION |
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

## PHASE 2 — THE FOUNDRY PIT ARENA

| Task | Description | Status |
|---|---|---|
| 2.1 | Arena foundation (140m × 140m octagon) | COMPLETED |
| 2.2 | Perimeter walls (8m angled steel) | COMPLETED |
| 2.3 | Central platform (30m, 2.5m high, 4 ramps) | COMPLETED |
| 2.4 | Four L-shaped pillar bunkers | COMPLETED |
| 2.5 | East & west boost pads | COMPLETED |
| 2.6 | Central furnace hazard (45s/4s/10s/30 DPS) | COMPLETED |
| 2.7 | Six safe spawn points & farthest-enemy selector | COMPLETED |
| 2.8 | Eight pickup locations & pad visuals | COMPLETED |
| 2.9 | Industrial environment props & lighting | PENDING VERIFICATION |
| 2.10 | Arena optimization (shared mats, pools, LOD) | COMPLETED |

*(Task 2.9 builds and renders cleanly with zero TS/ESLint errors; marked `PENDING VERIFICATION` until visually inspected in browser.)*

---

# 5. COMPLETED WORK

### Phase 0 & Phase 1 (2026-12-23)
- Phase 0 foundation pushed (`6ec5b1a`).
- Phase 1 vehicle physics, visuals, camera, audio, driving HUD, and 11 unit tests pushed (`3f4f912`..`647ec43`).

### Phase 2 (2026-12-23)
- **2.1–2.4** (`25f542c`): Created `packages/shared/src/arena/foundryPit.ts` defining the 140m × 140m octagonal layout (`apothem = 70m`), 8 angled 8m perimeter wall planes, 30m central platform at `2.5m`, 4 sloped 11m-wide ramps, 8 retaining curb boxes, 4 symmetric L-shaped bunkers (8 AABBs), `sampleFoundryElevation`, `resolveOctagonArenaBounds`, `isInsideFoundryArena`, and exact spawn/pickup coordinates.
- **2.5–2.8** (`b8746a7`): Created `packages/shared/src/arena/hazards.ts` (`FurnaceStateMachine` with 45s/4s/10s/30 DPS + `triggerWarningNow()`, `BoostPadTracker` with `1.5s` cooldown & `+32` boost reward + velocity kick, `selectFarthestSafeSpawn`, and `resolveFoundryCollisions`).
- **2.9–2.10** (`0d91a44`): Built `apps/web/src/arena/FoundryPitBuilder.ts` generating The Foundry Pit from `FOUNDRY_PIT_LAYOUT` with shared PBR materials, angled walls & buttresses, central platform & sloped ramps, caution trim, corner warning beacon towers, molten furnace core + erupting plume + dynamic point light, east/west animated chevron boost pads, 8 pulsing pickup pads, dual overhead bridge cranes, smokestacks, 20-puff pooled rising steam vents, and distance-based LOD culling.
- **Scene integration & tests:** Upgraded `SkidMarkPool.ts` to accept ground elevation `y`, built `FoundryArenaScene.ts` (with `F` hotkey / button to trigger furnace warning immediately, live elevation badge, boost pad flash, furnace burn alert, and arena optimization stats), updated `index.html`, `styles.css`, and `main.ts`, and added `tests/unit/foundryArena.test.ts` (7 tests; 21/21 total passing).

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Client (`apps/web`)
- Entry scene is now `FoundryArenaScene` inside **THE FOUNDRY PIT**.
- Controls: `WASD`/Arrows drive, `SPACE` drift, `SHIFT` boost, `1`/`2`/`3` vehicle class, `F` trigger furnace warning, `R` reset, `M` mute.
- Previous Phase 0 (`engine/bootstrap.ts`) and Phase 1 (`scenes/DrivingTestScene.ts`) scenes remain intact for reference.

## Server (`apps/server`)
- Ready to consume `@iron-drift/shared` Foundry Pit geometry, collisions, furnace cycle, boost pads, and spawns in Phase 4.

## Shared Package (`packages/shared`)
- Single source of truth for vehicle configs, input sanitization, fixed-step physics, collisions, arena layout, elevation sampling, boost pads, furnace hazard state machine, and safe spawn evaluation.

---

# 7. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Phase 0 & 1 checks | PASS | 14/14 unit tests, builds, lint, typecheck |
| `shared` build & typecheck | PASS | 0 errors |
| `web` Vite build | PASS | 1,451 modules, `2,187.88 kB` raw / `569.93 kB` gzip (8.57s) |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects passed, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |
| Unit tests (`tests/unit/shared.test.ts`) | PASS | 3/3 passed (6ms) |
| Unit tests (`tests/unit/foundryArena.test.ts`) | PASS | 7/7 passed (14ms) |
| Unit tests (`tests/unit/vehiclePhysics.test.ts`) | PASS | 11/11 passed (51ms) |
| Live browser playtest | PENDING | Local check ready at `http://localhost:5173` |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001..004:** Recorded in Phases 0 & 1.
- **ISSUE-005 (Phase 2):** ESLint `prefer-const` on `rz` in `apps/web/src/arena/FoundryPitBuilder.ts` — changed to `const`, re-verified lint cleanly (0 errors).

### Open Blockers / Limitations
- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001..008:** Recorded in Phases 0 & 1.
- **ADR-009 (2026-12-23):** Define The Foundry Pit layout, octagonal wall planes, ramps, bunkers, boost pads, furnace cycle, spawns, and pickup locations strictly in `packages/shared/src/arena/` so PlayCanvas visuals and future Colyseus server collision share a 1:1 source of truth.
- **ADR-010 (2026-12-23):** Use shared PBR material palette, simplified AABB/plane collision decoupled from visual trim meshes, pooled steam particles, and distance-based prop culling for consistent mobile performance.

---

# 10. PERFORMANCE RECORD

- Client production bundle (Phase 2 Foundry Pit): `2,187.88 kB` raw (`569.93 kB` gzip).
- Arena stats exposed live in HUD (`entityCount`, `materialCount`, `staticObstacles`, `spawnPoints`, `pickupLocations`).
- Interactive FPS profiling pending browser session.

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phase 0:** Foundation & GitHub repo created (`6ec5b1a`).
- **2026-12-23 — Phase 1:** Vehicle physics & driving prototype (`3f4f912`..`647ec43`).
- **2026-12-23 — Phase 2:** The Foundry Pit Arena (`25f542c`..latest).

---

# 12. PHASE COMPLETION RECORD

- **Phase 0 & Phase 1:** Completed and pushed to `origin/main`.
- **Phase 2:** Automated build, typecheck, ESLint, and 21/21 unit tests **PASS**. Pending user visual check and approval to begin Phase 3.

---

# 13. NEXT ACTION

1. Playtest The Foundry Pit locally (`corepack pnpm --filter @iron-drift/web run dev` → `http://localhost:5173`): drive up all 4 ramps, test east/west boost pads, press `F` to test the furnace warning/active eruption & 30 DPS burn on the central deck, and test wall/bunker collisions.
2. Approve Phase 2 to begin **Phase 3 — Combat and Weapon Systems**.
