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

Current development stage: PHASE 8 IMPLEMENTED — ALL 48/48 TESTS PASS & LIVE POSTGRESQL MIGRATION VERIFIED / PENDING VISUAL CHECK & USER APPROVAL.

Current phase: PHASE 8 — MAIN MENU AND GARAGE.

Overall project status: Phases 0–7 completed (including live PostgreSQL migration `init_guest_persistence` & CRUD smoke test); Phase 8 implemented across all subphases (8.1–8.7) and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 8 — MAIN MENU AND GARAGE.

## Current Task

All Phase 8 subphases (8.1–8.7) implemented, verified (`48/48` tests passing, 0 lint errors/warnings, 5/5 strict typechecks), and committed/pushed to `origin/main`. Awaiting live browser walkthrough and user approval to begin **Phase 9 — Progression and Achievements**.

## Last Verified Milestone

- **Phase 7 live DB verified:** `20261223101217_init_guest_persistence` migration applied to PostgreSQL 16 (`iron-drift-postgres`), committed & pushed (`f5ecfcb`), and verified with live create/read/delete CRUD round-trip (`LIVE_DB_OK`).
- **Phase 8 Main Menu & Garage:** Full navigation shell (`HOME`, `PLAY`, `GARAGE`, `LOADOUT`, `CAREER`, `LEADERBOARD`, `SOCIAL`, `SETTINGS`), live 3D industrial turntable `GarageScene` with drag-to-orbit & scroll zoom, pure cosmetic catalog (paint, wheels, decals, body kit, underglow, exhaust flames — zero stat advantage) persisted via `LoadoutService`, live cosmetic rendering in Garage & Arena, real `CAREER` profile name edit (`PATCH /api/profile`) & match history, Top-3 `RESULTS` podium + XP preview, and `cosmetics.test.ts` (`48/48` total tests passing).

## Current Blockers

1. **Automated Chrome visual inspection (BLK-001):** Remains unavailable (`DevToolsActivePort` missing). Playtest locally at `http://localhost:5173`.

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 8 completion to begin **Phase 9 — Progression and Achievements**.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed) |
| 1 | Vehicle Physics and Driving | COMPLETED (approved, pushed) |
| 2 | The Foundry Pit Arena | COMPLETED (approved, pushed) |
| 3 | Combat and Weapon Systems | COMPLETED (approved, pushed) |
| 4 | Authoritative Multiplayer | COMPLETED (approved, pushed) |
| 5 | Match Lifecycle and Game Modes | COMPLETED (approved, pushed) |
| 6 | Desktop and Mobile Interface | COMPLETED (approved, pushed) |
| 7 | Guest Accounts and Persistence | COMPLETED (live Postgres verified, pushed) |
| 8 | Main Menu and Garage | PENDING VERIFICATION |
| 9 | Progression and Achievements | BLOCKED |
| 10 | Social and Competitive Multiplayer | BLOCKED |
| 11 | Content Expansion | BLOCKED |
| 12 | Production Hardening and Launch | BLOCKED |

---

# 4. CURRENT PHASE TASK TRACKER

## PHASE 8 — MAIN MENU AND GARAGE

| Task | Description | Status |
|---|---|---|
| 8.1 | Main Menu shell (`HOME`..`SETTINGS`) | COMPLETED |
| 8.2 | Cinematic 3D Garage turntable & orbit camera | COMPLETED |
| 8.3 | Vehicle selection (Viper, Bruiser, Titan + stats + persistence) | COMPLETED |
| 8.4 | Cosmetic catalog & live preview (paint, wheels, decals, kit, glow, exhaust) | COMPLETED |
| 8.5 | Loadout screen (signature ability, weapon pool, cosmetics) | COMPLETED |
| 8.6 | Matchmaking panel (FFA, 3v3 TDM, private room code, solo) | COMPLETED |
| 8.7 | Match Results podium & XP preview | COMPLETED |

---

# 5. COMPLETED WORK

### Phases 0–7 (2026-12-23)
- Foundation, physics, Foundry Pit Arena, combat/weapons, 6-player Colyseus multiplayer, FFA/3v3 TDM lifecycle, desktop/mobile UI + PWA shell, guest auth & PostgreSQL persistence + committed live migration `20261223101217_init_guest_persistence` (`6ec5b1a`..`f5ecfcb`).

### Phase 8 (2026-12-23)
- **8.3–8.4** (`06ca3f1`): Created `packages/shared/src/cosmetics/index.ts` (paint, wheels, decals, body kits, underglow, exhaust options, `sanitizeLoadout`, `findCosmeticHex`, `estimateMatchXpPreview`).
- **8.2** (`ecfd9ec`): Created `LoadoutService.ts` (`localStorage` persistence), added `applyLoadout` / `setExhaustPreview` to `VehicleVisual.ts`, and built `GarageScene.ts` (rotating steel turntable, hangar bay, warm/cyan lightbars, drag-to-orbit, wheel zoom).
- **8.1, 8.5–8.7:** Created `MainMenu.ts` (all 8 nav actions, zero fake leaderboard entries), wired `menu` / `multiplayer` / `solo` flow in `main.ts` (including passing persisted `displayName`, `playerId`, `loadout`, and single-connect `isPrivate`/`roomCode`), added Top-3 podium + XP preview bar to `RESULTS`, added `MENU` buttons to HUD & Pause menu, and added `tests/unit/cosmetics.test.ts` (3 tests; `48/48` total passing).

---

# 6. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Live PostgreSQL migration (`init_guest_persistence`) | PASS | Applied to Postgres 16; create/read/delete round-trip `LIVE_DB_OK` |
| `tests/unit/shared.test.ts` | PASS | 3/3 passed |
| `tests/unit/vehiclePhysics.test.ts` | PASS | 11/11 passed |
| `tests/unit/foundryArena.test.ts` | PASS | 7/7 passed |
| `tests/unit/combatWeapons.test.ts` | PASS | 8/8 passed |
| `tests/unit/matchLifecycle.test.ts` | PASS | 6/6 passed |
| `tests/unit/uiSettings.test.ts` | PASS | 3/3 passed |
| `tests/unit/persistence.test.ts` | PASS | 4/4 passed |
| `tests/unit/cosmetics.test.ts` | PASS | 3/3 passed |
| `tests/multiplayer/arenaRoom.test.ts` | PASS | 3/3 passed |
| `web` Vite build | PASS | 1,529 modules, `2,414.13 kB` raw / `638.17 kB` gzip |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |

---

# 7. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001..012:** Recorded in Phases 0–6.
- **ISSUE-013 (Phase 8):** `bodyEl` typed as `HTMLDivElement` instead of `HTMLElement` in `MainMenu.ts`, and inline `import()` type annotations warned in `MultiplayerArenaScene.ts`. Fixed cleanly; 0 errors, 0 warnings.

### Open Blockers / Limitations
- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 8. NEXT ACTION

1. Playtest the full **IRON DRIFT** experience locally (Start Postgres via `docker compose up -d`, server via `corepack pnpm --filter @iron-drift/server run start`, client via `corepack pnpm --filter @iron-drift/web run dev` → `http://localhost:5173`).
2. Approve Phase 8 to begin **Phase 9 — Progression and Achievements** (server-awarded XP, account levels, vehicle mastery, achievements, cosmetic inventory, career history, and seasonal foundation).
