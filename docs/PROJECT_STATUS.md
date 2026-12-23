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

Current development stage: PHASE 10 IMPLEMENTED — ALL 58/58 TESTS PASS & LIVE POSTGRESQL MIGRATED/VERIFIED / PENDING USER APPROVAL.

Current phase: PHASE 10 — SOCIAL AND COMPETITIVE MULTIPLAYER.

Overall project status: Phases 0–9 approved & pushed; Phase 10 implemented across all subphases (10.1–10.8), live PostgreSQL migration `20261223110727_add_social_models` applied, verified (`58/58` tests passing, 0 lint/TS errors), and pushed per subphase.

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
| 9 | Progression and Achievements | COMPLETED (approved, pushed) |
| 10 | Social and Competitive Multiplayer | PENDING VERIFICATION |
| 11 | Content Expansion | BLOCKED |
| 12 | Production Hardening and Launch | BLOCKED |

---

# 3. PHASE 10 TASK TRACKER

| Task | Description | Status |
|---|---|---|
| 10.1 | Public Matchmaking (FFA, TDM, Ranked queues + `/api/rooms`) | COMPLETED |
| 10.2 | Private Rooms (create, join code, capacity, ready, host start) | COMPLETED |
| 10.3 | Party System (`Party`/`PartyMember`, max 3, join code, host promotion) | COMPLETED |
| 10.4 | Friends (`Friendship` CRUD, online presence tracker, invites) | COMPLETED |
| 10.5 | Ranked Mode (Elo/MMR deltas, Iron–Apex tiers, min 2 players) | COMPLETED |
| 10.6 | Leaderboards (Global & Seasonal paginated `/api/leaderboard` + UI) | COMPLETED |
| 10.7 | Spectator System (read-only `joinById`, camera cycling, input blocking) | COMPLETED |
| 10.8 | Competitive Validation (`RankedMatchLog` duplicate guard, party cap) | COMPLETED |

---

# 4. COMPLETED WORK — PHASE 10 (2026-12-23)

- **10.5, 10.8 Shared** (`d83f045`): Created `packages/shared/src/competitive/index.ts` (`getRankInfo`, `clampRating`, `computeExpectedScore`, `computeFfaRatingDeltas`, `computeTdmRatingDeltas`, `isRankedEligible`, `canJoinParty`, `sanitizeInviteCode`, `validateLeaderboardQuery`).
- **10.3, 10.4, 10.8 DB** (`17b0b2d`): Added `Friendship`, `Party`, `PartyMember`, and `RankedMatchLog` to `database/prisma/schema.prisma` and applied live migration `20261223110727_add_social_models` to PostgreSQL 16.
- **10.1–10.8 Server** (`7529f66`): Added `presenceTracker.ts`, `competitiveStore.ts`, `ArenaRoom` ranked enforcement + spectator slot headroom (`lock()` at 6 fighters so `joinOrCreate` overflow still allocates new rooms) + strict input blocking for spectators + active room registry (`GET /api/rooms`), plus `/api/leaderboard`, `/api/friends*`, and `/api/parties*`.
- **UI** (`f3314f4`): Added `SocialService.ts`, Ranked FFA card, paginated Global/Season 0 `LEADERBOARD` tab with rank tier pills, full `SOCIAL` tab (Party squad, Friends + live presence, Live Matches spectator browser), spectator follow camera cycling (`Tab`/`←`/`→`), and fixed leftover XP preview text in `main.ts`.
- **Tests & Docs:** Added `tests/unit/competitive.test.ts` (5 tests) and ranked/spectator/`/api/rooms` multiplayer test (`arenaRoom.test.ts`, 4 tests).

---

# 5. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Live PostgreSQL migration (`add_social_models`) | PASS | Applied to Postgres 16 |
| Live PostgreSQL Phase 10 round-trip | PASS | Verified friends, party, Elo update, duplicate guard, leaderboard query |
| Unit tests (10 suites) | PASS | `54/54` passed (`shared` 3, `vehiclePhysics` 11, `foundryArena` 7, `combatWeapons` 8, `matchLifecycle` 6, `uiSettings` 3, `persistence` 4, `cosmetics` 3, `progression` 4, `competitive` 5) |
| Multiplayer integration (`arenaRoom.test.ts`) | PASS | `4/4` passed |
| `web` Vite build | PASS | `1,532` modules, `2,430.20 kB` raw / `641.53 kB` gzip |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |

---

# 6. KNOWN ISSUES / BLOCKERS

- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 7. NEXT ACTION

Approve Phase 10 to begin **Phase 11 — Content Expansion** (new vehicles: Raptor, Phantom, Havoc, Warden; new arenas: Neon District, Dust Devil, Frostbite; additional weapons: Tesla Arc, Aegis Shield, Orbital Strike, Gravity Pulse; new modes: Core Control, Last Car Standing).
