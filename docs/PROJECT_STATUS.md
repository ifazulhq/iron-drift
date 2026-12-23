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

Current development stage: PHASE 3 IMPLEMENTED — ALL AUTOMATED TESTS PASS (29/29) / PENDING LIVE BROWSER PLAYTEST & USER APPROVAL.

Current phase: PHASE 3 — COMBAT AND WEAPON SYSTEMS.

Overall project status: Phases 0–2 approved & pushed to GitHub; Phase 3 implemented across all subphases (3.1–3.12), verified by unit tests/typecheck/lint/build, and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA.

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 3 — COMBAT AND WEAPON SYSTEMS.

## Current Task

All Phase 3 subphases (3.1–3.12) implemented, automated checks passing (29/29 tests), and committed/pushed to `origin/main`. Awaiting live playtest and user approval to begin Phase 4 (Authoritative Multiplayer).

## Last Verified Milestone

Complete local combat prototype inside THE FOUNDRY PIT: health/damage/assist (`6s` window) system, autocannon (`5 rps`, `6` dmg), homing rocket (`35°` cone, `1.5 rad/s`, `45` splash / `5m`), proximity mine (`1.0s` arm, `4.5m` trigger, `55` dmg + knock-up), EMP (`10m`, `20` dmg, boost drain, `40%` slow `2.5s`), nano-repair (`+50 HP`, debuff cleanse), signature abilities (Phase Dash, Shock Ram, Fortress Mode), 12s pickup manager, pooled VFX/explosions, combat Web Audio SFX, hit markers, damage vignette, hit-stop, kill feed, wreckage/respawns, and 8 new combat unit tests (29/29 passing total).

## Current Blockers

1. **Browser visual/playtest verification (BLK-001):** Automated Chrome inspection remains unavailable until Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`). Playtest locally via `corepack pnpm --filter @iron-drift/web run dev` (`http://localhost:5173`).
2. **PostgreSQL live connection:** Deferred to Phase 7.

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 3 completion to begin **Phase 4 — Authoritative Multiplayer**.

---

# 3. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed to GitHub) |
| 1 | Vehicle Physics and Driving | COMPLETED (approved by user, pushed) |
| 2 | The Foundry Pit Arena | COMPLETED (approved by user, pushed) |
| 3 | Combat and Weapon Systems | PENDING VERIFICATION |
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

## PHASE 3 — COMBAT AND WEAPON SYSTEMS

| Task | Description | Status |
|---|---|---|
| 3.1 | Health system (HP, maxHP, heal, death) | COMPLETED |
| 3.2 | Damage attribution, last-damager, 6s assists | COMPLETED |
| 3.3 | Autocannon (5 rps, 6 dmg, cooldown) | COMPLETED |
| 3.4 | Homing Rocket (35° cone, 45 splash, 5m) | COMPLETED |
| 3.5 | Proximity Mine (1s arm, 4.5m, 55 dmg, knock-up) | COMPLETED |
| 3.6 | EMP (10m, 20 dmg, boost drain, 40% slow 2.5s) | COMPLETED |
| 3.7 | Nano-Repair (+50 HP, debuff cleanse) | COMPLETED |
| 3.8 | Signature abilities (Phase Dash, Shock Ram, Fortress) | COMPLETED |
| 3.9 | Pickup system (replacement, 12s respawn) | COMPLETED |
| 3.10 | Destruction, explosion & safe respawn | COMPLETED |
| 3.11 | Combat feedback (hit markers, vignette, SFX, hit-stop) | PENDING VERIFICATION |
| 3.12 | Combat unit testing | COMPLETED |

---

# 5. COMPLETED WORK

### Phases 0–2 (2026-12-23)
- Foundation, GitHub repo, physics prototype, and Foundry Pit Arena all implemented, verified, and pushed to `origin/main` (`6ec5b1a`..`502129d`).

### Phase 3 (2026-12-23)
- **3.1–3.2** (`6c7a1a7`): `packages/shared/src/combat/{types,healthDamage}.ts` — health, damage validation, invulnerability/Fortress DR, last-damager tracking, 6s assist window, healing + debuff cleansing, and timer stepping.
- **3.3–3.7** (`73699ea`): `packages/shared/src/weapons/{configs,weaponSystem}.ts` — autocannon, homing rocket (`35°` lock cone + `1.5 rad/s` turn), proximity mine (`1s` arm + knock-up impulse), EMP shockwave, and nano-repair.
- **3.8–3.9** (`21731b6`): `packages/shared/src/combat/abilities.ts` (Phase Dash, Shock Ram, Fortress Mode) and `packages/shared/src/weapons/pickups.ts` (`PickupManager` with 8 Foundry Pit pads, replacement policy, `12s` respawn).
- **3.10–3.11** (`69f8cf9` + scene commit): `CombatVfxPool.ts` (pooled bolts, rockets, mines, pickup icons, explosions/EMP rings), `CombatAudio.ts`, weapon bindings in `InputManager.ts` (`LMB/J`, `RMB/E`, `Q`), `FoundryCombatScene.ts` (2 target bots, starter rocket, ram damage, vertical knock-up gravity, `40ms` hit-stop, kill feed, `3s` safe respawn), and upgraded HUD (`index.html`, `styles.css`, `main.ts`).
- **3.12**: `tests/unit/combatWeapons.test.ts` (8 tests covering every weapon, ability, assist window, and pickup respawn). All 29 workspace unit tests pass.

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Client (`apps/web`)
- Entry scene is `FoundryCombatScene` inside **THE FOUNDRY PIT**.
- Controls: `WASD`/Arrows drive, `SPACE` drift, `SHIFT` boost, `LMB`/`J` autocannon, `RMB`/`E` special weapon, `Q` signature ability, `1`/`2`/`3` class, `F` furnace warning, `R` reset, `M` mute.

## Server (`apps/server`)
- Ready for Phase 4 authoritative multiplayer integration using `@iron-drift/shared` physics, arena, combat, weapons, abilities, and pickups directly.

## Shared Package (`packages/shared`)
- Single source of truth for vehicles, physics, collisions, Foundry Pit arena, hazards, combat/health/assists, abilities, weapons, and pickups.

---

# 7. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Phases 0–2 checks | PASS | 21/21 unit tests, builds, lint, typecheck |
| `shared` build & typecheck | PASS | 0 errors |
| `web` Vite build | PASS | 1,461 modules, `2,215.59 kB` raw / `578.04 kB` gzip (10.17s) |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects passed, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |
| Unit tests (`shared.test.ts`) | PASS | 3/3 passed (5ms) |
| Unit tests (`foundryArena.test.ts`) | PASS | 7/7 passed (10ms) |
| Unit tests (`combatWeapons.test.ts`) | PASS | 8/8 passed (13ms) |
| Unit tests (`vehiclePhysics.test.ts`) | PASS | 11/11 passed (47ms) |
| Live browser playtest | PENDING | Local check ready at `http://localhost:5173` |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001..005:** Recorded in Phases 0–2.
- **ISSUE-006 (Phase 3):** Proximity mine splash detonation damaged its own parked owner inside the splash radius during unit testing (`expected 2 to be 1`).
  - **Fix:** Extended owner immunity in `detonateSplash` (`packages/shared/src/weapons/weaponSystem.ts`) so owners never take accidental self-damage from their own rockets or proximity mines.
  - **Verification:** Rebuilt `@iron-drift/shared` and re-ran `corepack pnpm test` — 29/29 passed.

### Open Blockers / Limitations
- **BLK-001:** Automated Chrome visual inspection pending (`DevToolsActivePort` missing).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001..010:** Recorded in Phases 0–2.
- **ADR-011 (2026-12-23):** Keep all weapon firing, splash damage, mine arming, EMP effects, signature abilities, pickup timers, and damage/assist attribution in pure TypeScript inside `packages/shared/` so Phase 4 Colyseus rooms stay strictly server-authoritative with zero duplicated logic.
- **ADR-012 (2026-12-23):** Consistent single-slot special weapon replacement policy on pickups; Nano-Repair is carried in slot like offensive pickups so players choose when to trigger it.

---

# 10. PERFORMANCE RECORD

- Client production bundle (Phase 3 combat prototype): `2,215.59 kB` raw (`578.04 kB` gzip).
- All bolts (48), rockets (12), mines (16), pickup icons (8), and explosion spheres (18) are preallocated in `CombatVfxPool`.

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phase 0:** Foundation & GitHub repo created (`6ec5b1a`).
- **2026-12-23 — Phase 1:** Vehicle physics & driving prototype (`3f4f912`..`647ec43`).
- **2026-12-23 — Phase 2:** The Foundry Pit Arena (`25f542c`..`502129d`).
- **2026-12-23 — Phase 3:** Combat & weapon systems (`6c7a1a7`..latest).

---

# 12. PHASE COMPLETION RECORD

- **Phases 0–2:** Completed and pushed to `origin/main`.
- **Phase 3:** Automated build, typecheck, ESLint, and 29/29 unit tests **PASS**. Ready for user playtest and approval to begin Phase 4.

---

# 13. NEXT ACTION

1. Playtest combat locally (`corepack pnpm --filter @iron-drift/web run dev` → `http://localhost:5173`): fire autocannon (`LMB`/`J`), launch starter Homing Rocket (`RMB`/`E`), collect pickups (Mine / EMP / Nano-Repair / Rocket), trigger signature ability (`Q`), ram bots at high speed, and verify eliminations/respawns.
2. Approve Phase 3 to begin **Phase 4 — Authoritative Multiplayer**.
