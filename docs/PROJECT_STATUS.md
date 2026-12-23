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

Current development stage: PHASE 4 IMPLEMENTED — ALL 32/32 TESTS PASS (INCLUDING REAL 6-CLIENT COLYSEUS MULTIPLAYER) / PENDING LIVE BROWSER MULTI-TAB CHECK & USER APPROVAL.

Current phase: PHASE 4 — AUTHORITATIVE MULTIPLAYER.

Overall project status: Phases 0–3 approved & pushed; Phase 4 implemented across all subphases (4.1–4.11), verified by real 6-client WebSocket integration tests, and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 4 — AUTHORITATIVE MULTIPLAYER.

## Current Task

All Phase 4 subphases (4.1–4.11) implemented, verified (`32/32` tests passing, 0 lint/TS errors), and committed/pushed to `origin/main`. Awaiting live multi-tab browser playtest and user approval to begin **Phase 5 — Match Lifecycle and Game Modes**.

## Last Verified Milestone

Real 6-player server-authoritative Colyseus `0.16` `ArenaRoom` (`30 Hz` fixed sim / `20 Hz` state patches), strict protocol validation + rate limiter, client-side prediction & reconciliation (`lastAckSeq`), Hermite + Quaternion SLERP remote interpolation (`100ms` buffer), combat/pickup/furnace network sync, `20s` unexpected disconnect reconnection, live multiplayer scene with zero fake bots + solo practice toggle, and 3 real WebSocket integration tests (`tests/multiplayer/arenaRoom.test.ts`).

## Current Blockers

1. **Browser visual/multi-tab playtest (BLK-001):** Automated Chrome inspection remains unavailable until Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`). You can test live multiplayer locally right now by starting both server & client and opening multiple tabs at `http://localhost:5173`.
2. **PostgreSQL live connection:** Deferred to Phase 7.

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 4 completion to begin **Phase 5 — Match Lifecycle and Game Modes**.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed to GitHub) |
| 1 | Vehicle Physics and Driving | COMPLETED (approved by user, pushed) |
| 2 | The Foundry Pit Arena | COMPLETED (approved by user, pushed) |
| 3 | Combat and Weapon Systems | COMPLETED (approved by user, pushed) |
| 4 | Authoritative Multiplayer | PENDING VERIFICATION |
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

## PHASE 4 — AUTHORITATIVE MULTIPLAYER

| Task | Description | Status |
|---|---|---|
| 4.1 | Colyseus `ArenaRoom` (max 6 players, lifecycle) | COMPLETED |
| 4.2 | Network schemas (`ArenaState`, `Player`, `Projectile`, `Mine`, `Pickup`) | COMPLETED |
| 4.3 | Player joining, identity, safest spawn | COMPLETED |
| 4.4 | Input protocol, sequence numbers, validation, rate limiting | COMPLETED |
| 4.5 | Server 30 Hz fixed simulation using `@iron-drift/shared` | COMPLETED |
| 4.6 | 20 Hz state sync & entity spawn/remove | COMPLETED |
| 4.7 | Client prediction, ack handling & reconciliation | COMPLETED |
| 4.8 | Remote Hermite + Quaternion SLERP interpolation (`100ms`) | COMPLETED |
| 4.9 | Authoritative combat, projectile, pickup & score sync | COMPLETED |
| 4.10 | Disconnect handling, `20s` reconnect & room cleanup | COMPLETED |
| 4.11 | Real 2/6-client multiplayer integration tests | COMPLETED |

---

# 5. COMPLETED WORK

### Phases 0–3 (2026-12-23)
- Foundation, GitHub repo, physics prototype, Foundry Pit Arena, and full combat/weapon systems pushed (`6ec5b1a`..`c9db039`).

### Phase 4 (2026-12-23)
- **4.1–4.2** (`8805aff`): Added `packages/shared/src/validation/protocol.ts` (`NET_MESSAGES`, `validateClientInput`, `validateVehicleId`, `sanitizeDisplayName`, `MessageRateLimiter`) and `apps/server/src/schemas/ArenaState.ts` (`PlayerSchema`, `ProjectileSchema`, `MineSchema`, `PickupSchema`, `ArenaState`).
- **4.3–4.6, 4.9–4.10** (`9de67e4`): Implemented authoritative `apps/server/src/rooms/ArenaRoom.ts` (`30 Hz` sim, `20 Hz` patchRate, max 6 clients, strict validation, rate limiting, combat/ram/furnace/pickup sync, kill/assist scoring, `20s` unexpected-disconnect reconnection, clean disposal) and registered `"arena"` in `apps/server/src/index.ts`.
- **4.7–4.8** (`b84f0a6`): Added `apps/web/src/network/SnapshotInterpolator.ts` (`100ms` buffer, cubic Hermite position, `pc.Quat.slerp` yaw, `150ms` bounded extrapolation) and `apps/web/src/network/NetworkClient.ts` (Colyseus `0.16`, live RTT ping, reconnect token storage, sequenced pending inputs).
- **Scene integration & tests:** Built `apps/web/src/scenes/MultiplayerArenaScene.ts` (zero fake bots, prediction/reconciliation, remote interpolation, live scoreboard/ping/status), updated `index.html`, `styles.css`, and `main.ts` with `SOLO PRACTICE` toggle, and verified real 6-client WebSocket multiplayer + overflow + invalid input rejection + reconnection in `tests/multiplayer/arenaRoom.test.ts` (32/32 tests passing).

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Client (`apps/web`)
- Defaults to `MultiplayerArenaScene` connecting to `ws://localhost:2567` room `"arena"`.
- Clean toggle button switches to offline `FoundryCombatScene` (`SOLO PRACTICE`) when server isn't running. Zero fake multiplayer bots.

## Server (`apps/server`)
- Exposes `foundation` (Phase 0 smoke room) and `arena` (`ArenaRoom`, max 6 players, `30 Hz` sim / `20 Hz` sync).
- HTTP companion endpoints: `/health` and `/api/meta`.

---

# 7. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Phases 0–3 unit suites (4 files) | PASS | 29/29 passed |
| `tests/multiplayer/arenaRoom.test.ts` | PASS | 3/3 passed (6 real clients + 7th overflow, auth movement/seq/invalid rejection/ping, unexpected disconnect reconnect) |
| `server` build & typecheck | PASS | 0 errors |
| `web` Vite build | PASS | 1,516 modules, `2,364.86 kB` raw / `624.30 kB` gzip (6.70s) |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects passed, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |
| Multi-tab browser playtest | PENDING | Ready locally at `http://localhost:5173` + server `2567` |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001..006:** Recorded in Phases 0–3.
- **ISSUE-007 (Phase 4):** `tests/multiplayer/arenaRoom.test.ts` initially imported `@colyseus/core` directly from root `tests/`, which pnpm strict isolation blocked.
  - **Fix:** Spawned the real compiled production server (`apps/server/dist/index.js`) on test port `2699` and resolved `colyseus.js` from `apps/web` via `createRequire`.
- **ISSUE-008 (Phase 4):** Reconnection test closed the socket with code `4000`, which is Colyseus's `CloseCode.CONSENTED` (triggering immediate removal instead of `allowReconnection`).
  - **Fix:** Simulated non-consented network drop with close code `4001`.
  - **Verification:** Reconnection test passed cleanly (`826ms`), restoring exact `sessionId` and setting `connected: true`.

### Open Blockers / Limitations
- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001..012:** Recorded in Phases 0–3.
- **ADR-013 (2026-12-23):** Multiplayer integration tests boot the exact compiled `apps/server/dist/index.js` binary over real WebSockets instead of mocking Colyseus internals.
- **ADR-014 (2026-12-23):** Client never fabricates opponents in multiplayer mode; solo offline practice is explicitly separated via the `SOLO PRACTICE` toggle.

---

# 10. PERFORMANCE RECORD

- Client production bundle (Phase 4 multiplayer): `2,364.86 kB` raw (`624.30 kB` gzip).
- Server tick budget: 30 Hz (`33.33ms`), patchRate: 20 Hz (`50ms`).

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phase 0:** Foundation & GitHub repo created (`6ec5b1a`).
- **2026-12-23 — Phase 1:** Vehicle physics & driving prototype (`3f4f912`..`647ec43`).
- **2026-12-23 — Phase 2:** The Foundry Pit Arena (`25f542c`..`502129d`).
- **2026-12-23 — Phase 3:** Combat & weapon systems (`6c7a1a7`..`c9db039`).
- **2026-12-23 — Phase 4:** Authoritative 6-player Colyseus multiplayer (`8805aff`..latest).

---

# 12. PHASE COMPLETION RECORD

- **Phases 0–3:** Completed and pushed to `origin/main`.
- **Phase 4:** Automated build, typecheck, ESLint, 29/29 unit tests, and 3/3 real 6-client multiplayer tests **PASS**. Ready for multi-tab playtest and approval to begin Phase 5.

---

# 13. NEXT ACTION

1. Start both server (`corepack pnpm --filter @iron-drift/server run start`) and client (`corepack pnpm --filter @iron-drift/web run dev`), open 2+ browser tabs at `http://localhost:5173`, and test live multiplayer driving, drifting, weapons, pickups, and scoreboard sync.
2. Approve Phase 4 to begin **Phase 5 — Match Lifecycle and Game Modes** (FFA & 3v3 TDM, matchmaking queues, private room codes, countdown, overtime, results).
