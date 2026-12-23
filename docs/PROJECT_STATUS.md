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

Current development stage: PHASE 9 IMPLEMENTED — ALL 52/52 TESTS PASS & LIVE POSTGRESQL MIGRATED/SEEDED / PENDING USER APPROVAL.

Current phase: PHASE 9 — PROGRESSION AND ACHIEVEMENTS.

Overall project status: Phases 0–8 approved & pushed; Phase 9 implemented across all subphases (9.1–9.7), live PostgreSQL migration applied & seeded (`SEED_OK`), verified (`52/52` tests passing, 0 lint/TS errors), and pushed per subphase.

---

# 2. PHASE PROGRESS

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
| 8 | Main Menu and Garage | COMPLETED (approved, pushed) |
| 9 | Progression and Achievements | PENDING VERIFICATION |
| 10 | Social and Competitive Multiplayer | BLOCKED |
| 11 | Content Expansion | BLOCKED |
| 12 | Production Hardening and Launch | BLOCKED |

---

# 3. PHASE 9 TASK TRACKER

| Task | Description | Status |
|---|---|---|
| 9.1 | XP system (base, kills, assists, damage cap, victory) | COMPLETED |
| 9.2 | Account levels & progressive XP curve | COMPLETED |
| 9.3 | Vehicle mastery (Viper, Bruiser, Titan + milestone rewards) | COMPLETED |
| 9.4 | Achievements (8 defs, progress tracking, anti-duplicate unlock) | COMPLETED |
| 9.5 | Cosmetic inventory (`Cosmetic`, `PlayerInventory`) | COMPLETED |
| 9.6 | Career stats, history & `/api/progression` UI | COMPLETED |
| 9.7 | Seasonal foundation (`Season 0: FOUNDRY IGNITION` + challenges) | COMPLETED |

---

# 4. COMPLETED WORK — PHASE 9 (2026-12-23)

- **9.1–9.4, 9.7** (`88aedf8`): Created `packages/shared/src/progression/index.ts` (`computeMatchXp`, `computeLevelFromXp`, `computeMasteryFromXp`, `ACHIEVEMENT_DEFS`, `MASTERY_REWARDS`, `ACTIVE_SEASON`, `SEASON_CHALLENGES`, `evaluateNewAchievements`).
- **9.3, 9.5, 9.7 DB** (`22091b1`): Expanded `database/prisma/schema.prisma` with all remaining MASTER_SPEC models (`Vehicle`, `PlayerVehicle`, `Cosmetic`, `PlayerInventory`, `Achievement`, `PlayerAchievement`, `Season`, `LeaderboardEntry`) and applied live migration `20261223105730_add_progression_models` to PostgreSQL 16.
- **9.5–9.6 Server** (`cd9a391`): Created `apps/server/src/persistence/progressionStore.ts` (`seedReferenceData`, `grantMatchRewards` with `skipDuplicates`, `getPlayerProgression`), verified live DB seeding (`SEED_OK`), wired startup seed + post-match rewards + `GET /api/progression` in `apps/server/src/index.ts`.
- **UI & Tests:** Upgraded `AuthService.ts`, `MainMenu.ts`, and `main.ts` so `CAREER` displays live Account Level/XP bar, Vehicle Mastery bars, Season 0 challenges, Achievements grid, and Inventory count. Added `tests/unit/progression.test.ts` (4 tests; `52/52` total passing).

---

# 5. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Live PostgreSQL migration (`add_progression_models`) | PASS | Applied to Postgres 16; `SEED_OK` |
| Unit tests (9 suites) | PASS | `49/49` passed (`shared` 3, `vehiclePhysics` 11, `foundryArena` 7, `combatWeapons` 8, `matchLifecycle` 6, `uiSettings` 3, `persistence` 4, `cosmetics` 3, `progression` 4) |
| Multiplayer integration (`arenaRoom.test.ts`) | PASS | `3/3` passed |
| `web` Vite build | PASS | `1,530` modules, `2,415.99 kB` raw / `638.53 kB` gzip |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |

---

# 6. KNOWN ISSUES / BLOCKERS

- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 7. NEXT ACTION

Approve Phase 9 to begin **Phase 10 — Social and Competitive Multiplayer** (parties, friends, ranked rating/ELO calculation, global & seasonal leaderboards backed by `LeaderboardEntry`, spectator mode, and competitive validation).
