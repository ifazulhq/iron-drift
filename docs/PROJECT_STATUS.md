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

Current development stage: PHASE 7 IMPLEMENTED — ALL 45/45 TESTS PASS / LIVE POSTGRESQL MIGRATION PENDING RUNNING DB INSTANCE.

Current phase: PHASE 7 — GUEST ACCOUNTS AND PERSISTENCE.

Overall project status: Phases 0–6 approved & pushed; Phase 7 implemented across all subphases (7.1–7.8), verified by automated tests/typecheck/lint/build/Prisma validate+generate, and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 7 — GUEST ACCOUNTS AND PERSISTENCE.

## Current Task

All Phase 7 subphases (7.1–7.8) implemented, verified (`45/45` tests passing, 0 lint/TS errors, Prisma schema valid & generated), and committed/pushed to `origin/main`. Ready for live PostgreSQL migration verification (`docker compose up -d` + `prisma migrate dev`) and user approval to begin **Phase 8 — Main Menu and Garage**.

## Last Verified Milestone

Guest-first persistent player system: full Prisma schema (`Player`, `PlayerSession`, `Match`, `MatchParticipant`, `PlayerStats`), CSPRNG SHA-256 cookie sessions (`HttpOnly`, `SameSite=Lax`, `Secure` in prod, 30-day TTL), transactional `PrismaPersistenceStore` with `matchUuid` duplicate-result protection (`P2002` safe), `/api/auth/{guest,me,logout}` + `PATCH /api/profile` endpoints, non-blocking `ArenaRoom` match result persistence hook, client `AuthService.ts` with honest ephemeral fallback when DB is offline, and 4 new persistence/security tests (`45/45` total passing).

## Current Blockers

1. **Live PostgreSQL instance (BLK-002):** Port `5432` was not running during Phase 7 verification and no `.env` exists yet. `docker-compose.yml` is now included so live migrations can be run via `docker compose up -d`, copy `.env.example` → `.env`, and `corepack pnpm run db:migrate:dev`.
2. **Automated Chrome visual inspection (BLK-001):** Remains unavailable until Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`).

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 7 completion to begin **Phase 8 — Main Menu and Garage**.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed to GitHub) |
| 1 | Vehicle Physics and Driving | COMPLETED (approved, pushed) |
| 2 | The Foundry Pit Arena | COMPLETED (approved, pushed) |
| 3 | Combat and Weapon Systems | COMPLETED (approved, pushed) |
| 4 | Authoritative Multiplayer | COMPLETED (approved, pushed) |
| 5 | Match Lifecycle and Game Modes | COMPLETED (approved, pushed) |
| 6 | Desktop and Mobile Interface | COMPLETED (approved, pushed) |
| 7 | Guest Accounts and Persistence | PENDING VERIFICATION (live Postgres DB migration pending) |
| 8 | Main Menu and Garage | BLOCKED |
| 9 | Progression and Achievements | BLOCKED |
| 10 | Social and Competitive Multiplayer | BLOCKED |
| 11 | Content Expansion | BLOCKED |
| 12 | Production Hardening and Launch | BLOCKED |

---

# 4. CURRENT PHASE TASK TRACKER

## PHASE 7 — GUEST ACCOUNTS AND PERSISTENCE

| Task | Description | Status |
|---|---|---|
| 7.1 | Anonymous guest identity creation & CSPRNG issuance | COMPLETED |
| 7.2 | Secure HttpOnly cookie sessions, expiry, revocation | COMPLETED |
| 7.3 | Prisma models (`Player`, `PlayerSession`, `Match`, `MatchParticipant`, `PlayerStats`) | COMPLETED |
| 7.4 | Profile system (display name, stats, history) | COMPLETED |
| 7.5 | Transactional match persistence (`ArenaRoom` hook) | COMPLETED |
| 7.6 | Career stats & win rate computation | COMPLETED |
| 7.7 | Session recovery & graceful offline fallback | COMPLETED |
| 7.8 | Persistence/duplicate/security automated tests | COMPLETED |

*(Live PostgreSQL migration apply awaits a running Postgres instance via `docker compose up -d`.)*

---

# 5. COMPLETED WORK

### Phases 0–6 (2026-12-23)
- Foundation, GitHub repo, physics, Foundry Pit Arena, combat/weapons, real 6-player authoritative multiplayer, full FFA/3v3 TDM lifecycle, and responsive desktop/mobile + PWA interface (`6ec5b1a`..`1aca286`).

### Phase 7 (2026-12-23)
- **7.3** (`73152e3`): Expanded `database/prisma/schema.prisma` (`Player`, `PlayerSession`, `Match`, `MatchParticipant`, `PlayerStats` with `@unique` `tokenHash`, `@unique` `matchUuid`, `@@unique([matchId, playerId])`) and added `docker-compose.yml` (PostgreSQL 16). Validated & generated Prisma Client `v6.19.3`.
- **7.1–7.2, 7.4–7.6** (`c2de5b9`): Built `apps/server/src/auth/sessionCrypto.ts`, `apps/server/src/persistence/{types,prismaStore}.ts` (transactional `$transaction`, `matchUuid` idempotency, `P2002` guard), and `apps/server/src/services/playerService.ts`.
- **Integration & Tests:** Added `/api/auth/{guest,me,logout}` and `PATCH /api/profile` in `apps/server/src/index.ts` (graceful `503` when DB unconfigured), non-blocking persistence hook on `RESULTS` in `ArenaRoom.ts`, client `apps/web/src/services/AuthService.ts`, optional `playerId` in `NetworkClient.ts`, and `tests/unit/persistence.test.ts` (4 tests; `45/45` total passing).

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Database (`database/prisma`)
- Schema validated & Prisma Client generated cleanly (`v6.19.3`).
- `docker-compose.yml` configures local PostgreSQL 16 matching `.env.example`.

## Server (`apps/server`)
- HTTP auth/profile routes return real `HttpOnly` cookies when `DATABASE_URL` is configured, and clean `503` errors when DB is absent (never crashes live game server).
- `ArenaRoom` persists completed matches asynchronously inside `$transaction` for players with persistent `playerId`.

## Client (`apps/web`)
- `AuthService.ts` implements guest-first zero-friction session restoration + honest ephemeral fallback when backend DB is unavailable.

---

# 7. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| `tests/unit/shared.test.ts` | PASS | 3/3 passed |
| `tests/unit/vehiclePhysics.test.ts` | PASS | 11/11 passed |
| `tests/unit/foundryArena.test.ts` | PASS | 7/7 passed |
| `tests/unit/combatWeapons.test.ts` | PASS | 8/8 passed |
| `tests/unit/matchLifecycle.test.ts` | PASS | 6/6 passed |
| `tests/unit/uiSettings.test.ts` | PASS | 3/3 passed |
| `tests/unit/persistence.test.ts` | PASS | 4/4 passed |
| `tests/multiplayer/arenaRoom.test.ts` | PASS | 3/3 passed |
| Prisma `db:validate` & `db:generate` | PASS | Schema valid; Client v6.19.3 generated in 167ms |
| `server` build & typecheck | PASS | 0 errors |
| `web` Vite build | PASS | 1,524 modules, `2,386.70 kB` raw / `630.19 kB` gzip |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |
| Live PostgreSQL migration apply | PENDING | Postgres not running on port 5432 during session |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001..012:** Recorded in Phases 0–6.

### Open Blockers / Limitations
- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).
- **BLK-002:** Live PostgreSQL server not started locally yet (`docker compose up -d` needed to execute first migration).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001..018:** Recorded in Phases 0–6.
- **ADR-019 (2026-12-23):** Store only SHA-256 hex digests of session tokens in `player_sessions.tokenHash` and deliver raw tokens strictly via `HttpOnly; SameSite=Lax` cookies (`Secure` in production).
- **ADR-020 (2026-12-23):** Enforce idempotent match persistence using unique `matchUuid` inside `prisma.$transaction(...)` + `P2002` handling so retried/replayed completions never double-count stats.
- **ADR-021 (2026-12-23):** Keep `PrismaPersistenceStore` loaded via dynamic import so `apps/server` builds cleanly even before `prisma generate` runs, and degrade gracefully with `503` when `DATABASE_URL` is absent.

---

# 10. PERFORMANCE RECORD

- Client production bundle (Phase 7): `2,386.70 kB` raw (`630.19 kB` gzip).
- Live DB query latency pending running PostgreSQL instance.

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phases 0–6:** Foundation, Physics, Arena, Combat, 6-Player Multiplayer, Match Lifecycle, Desktop/Mobile UI & PWA (`6ec5b1a`..`1aca286`).
- **2026-12-23 — Phase 7:** Guest Accounts & Persistence (`73152e3`..latest).

---

# 12. PHASE COMPLETION RECORD

- **Phases 0–6:** Completed and pushed to `origin/main`.
- **Phase 7:** Automated build, typecheck, ESLint, Prisma validate/generate, and 45/45 tests **PASS**. Live PostgreSQL migration awaits a running DB instance. Ready for user approval to begin Phase 8.

---

# 13. NEXT ACTION

1. Optional live DB verification: copy `.env.example` to `.env`, run `docker compose up -d`, and run `corepack pnpm run db:migrate:dev`.
2. Approve Phase 7 to begin **Phase 8 — Main Menu and Garage** (premium cinematic industrial main menu with live 3D garage showcase, rotation/camera controls, paint/wheels/decals/underglow/exhaust previews, and full navigation shell).
