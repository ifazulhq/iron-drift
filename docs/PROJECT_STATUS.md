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

Current development stage: PHASE 6 IMPLEMENTED — ALL 41/41 TESTS PASS / PENDING DEVICE PLAYTEST & USER APPROVAL.

Current phase: PHASE 6 — DESKTOP AND MOBILE INTERFACE.

Overall project status: Phases 0–5 approved & pushed; Phase 6 implemented across all subphases (6.1–6.10), verified by unit/multiplayer tests/typecheck/lint/build, and pushed per subphase.

Development strategy: Sequential, phase-based implementation.

Primary platform: Web.

Secondary platform: PWA (manifest + static-shell service worker configured).

Future packaging: Capacitor.

---

# 2. CURRENT DEVELOPMENT STATE

## Active Phase

PHASE 6 — DESKTOP AND MOBILE INTERFACE.

## Current Task

All Phase 6 subphases (6.1–6.10) implemented, verified (`41/41` tests passing, 0 lint/TS errors), and committed/pushed to `origin/main`. Awaiting physical desktop/mobile playtest and user approval to begin **Phase 7 — Guest Accounts and Persistence**.

## Last Verified Milestone

First-class desktop and mobile landscape interface: `@iron-drift/ui` tokens & settings sanitizer, strict `Touch.identifier` multi-touch floating joystick + simultaneous combat buttons (`FIRE`, `SPEC`, `ABIL`, `BOOST`, `DRIFT`), customizable settings modal (steering sensitivity, button size, opacity, left-handed mirror, auto-accelerate, touch mode, graphics preset pixel-ratio cap, audio volume/mute), Pause menu (`Esc`), portrait Rotate-Device overlay, Fullscreen toggle, safe-area landscape CSS, and installable PWA manifest + static-shell service worker (`sw.js` never caches `/api/`, `/health`, or WebSockets).

## Current Blockers

1. **Physical mobile & browser verification (BLK-001):** Automated Chrome inspection remains unavailable (`DevToolsActivePort` missing). Touch controls and portrait/landscape overlays should be verified on a real phone/tablet or Chrome DevTools device emulator (`Touch Controls: ALWAYS ON` in Settings works on desktop too).
2. **PostgreSQL live connection:** Required starting in **Phase 7**.

## Known Bugs

None open. (All resolved issues recorded in Section 8.)

## Pending User Approval

Approval of Phase 6 completion to begin **Phase 7 — Guest Accounts and Persistence**.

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
| 6 | Desktop and Mobile Interface | PENDING VERIFICATION |
| 7 | Guest Accounts and Persistence | BLOCKED |
| 8 | Main Menu and Garage | BLOCKED |
| 9 | Progression and Achievements | BLOCKED |
| 10 | Social and Competitive Multiplayer | BLOCKED |
| 11 | Content Expansion | BLOCKED |
| 12 | Production Hardening and Launch | BLOCKED |

---

# 4. CURRENT PHASE TASK TRACKER

## PHASE 6 — DESKTOP AND MOBILE INTERFACE

| Task | Description | Status |
|---|---|---|
| 6.1 | UI architecture, tokens, settings & joystick math | COMPLETED |
| 6.2 | Desktop controls + Pause (`Esc`) + Fullscreen | COMPLETED |
| 6.3 | Floating joystick (`Touch.identifier`, steer/drive) | COMPLETED |
| 6.4 | Combat buttons (`FIRE`, `SPEC`, `ABIL`, `BOOST`, `DRIFT`) | COMPLETED |
| 6.5 | Strict multi-touch simultaneous input tracking | COMPLETED |
| 6.6 | Live HUD (HP, boost, weapon, timer, score, feed, ping, FPS) | COMPLETED |
| 6.7 | Responsive landscape layout & safe-area handling | COMPLETED |
| 6.8 | Settings modal (sensitivity, scale, opacity, left-handed, auto-accel, gfx, audio) | COMPLETED |
| 6.9 | Landscape prompt, fullscreen & PWA shell | COMPLETED |
| 6.10 | Automated UI/settings/joystick unit tests | COMPLETED |

---

# 5. COMPLETED WORK

### Phases 0–5 (2026-12-23)
- Foundation, GitHub repo, physics, Foundry Pit Arena, combat/weapons, real 6-player authoritative multiplayer, and full FFA/3v3 TDM match lifecycle (`6ec5b1a`..`c0ee5fe`).

### Phase 6 (2026-12-23)
- **6.1** (`3779072`): Expanded `packages/ui` with theme tokens, `settings.ts` (`ControlSettings`, `sanitizeControlSettings`, `graphicsPresetPixelRatio`), and pure `joystick.ts` (`computeJoystickAxes`).
- **6.3–6.5, 6.8** (`5d4e42e`): Built `TouchControls.ts` (strict `Touch.identifier` multi-touch floating joystick + simultaneous combat buttons + left-handed mirror + auto-accelerate), `SettingsService.ts` (`localStorage` persistence + CSS vars), and updated `InputManager.ts` (`setExternalPrimaryFiring`, `Escape` pause callback).
- **6.8–6.9** (`472f649`): Added `apps/web/public/{manifest.webmanifest,icon.svg,sw.js}` (static-shell only, bypasses `/api/`, `/health`, and cross-origin WS) and `SettingsModal.ts`.
- **Integration & Tests:** Wired `SettingsService`, `SettingsModal`, `TouchControls`, Pause menu, Fullscreen toggle, Rotate-Device portrait overlay, and live pixel-ratio graphics presets across `MultiplayerArenaScene.ts`, `FoundryCombatScene.ts`, `index.html`, `styles.css`, and `main.ts`; added `tests/unit/uiSettings.test.ts` (3 tests; `41/41` total passing).

---

# 6. CURRENT IMPLEMENTATION DETAILS

## Client (`apps/web`)
- Desktop + Mobile landscape responsive interface with safe-area insets.
- Installable PWA manifest + static-shell service worker registered in production builds.
- Touch controls auto-activate on touch devices (and can be forced `ALWAYS ON` or `OFF` inside Settings).

## Server (`apps/server`)
- Unchanged in Phase 6 (`arena` 30Hz/20Hz room ready for Phase 7 persistent player identity & match history).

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
| `tests/multiplayer/arenaRoom.test.ts` | PASS | 3/3 passed |
| `web` Vite build | PASS | 1,524 modules, `2,386.68 kB` raw / `630.18 kB` gzip |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |

---

# 8. KNOWN ISSUES AND BUGS

### Resolved Issues
- **ISSUE-001..010:** Recorded in Phases 0–5.
- **ISSUE-011 (Phase 6):** ESLint flagged ServiceWorker globals (`self`, `caches`, `fetch`, `URL`) in `apps/web/public/sw.js`.
  - **Fix:** Added a scoped read-only `globals` block for `apps/web/public/sw.js` in `eslint.config.mjs`.
- **ISSUE-012 (Phase 6):** Floating-point `0.9999999999999999` vs `1` in `tests/unit/uiSettings.test.ts`.
  - **Fix:** Used `toBeCloseTo(1, 6)` for normalized joystick axes.

### Open Blockers / Limitations
- **BLK-001:** Physical mobile/browser visual check pending (`DevToolsActivePort` missing).

---

# 9. ARCHITECTURAL DECISIONS

- **ADR-001..016:** Recorded in Phases 0–5.
- **ADR-017 (2026-12-23):** Extract pure joystick vector math and control settings sanitization into `@iron-drift/ui` so mobile control logic is unit-testable in Node without DOM mocks.
- **ADR-018 (2026-12-23):** Service worker caches static shell only and never intercepts `/api/`, `/health`, or cross-origin WebSocket traffic.

---

# 10. PERFORMANCE RECORD

- Client production bundle (Phase 6): `2,386.68 kB` raw (`630.18 kB` gzip).
- Graphics presets (`low`/`medium`/`high`) dynamically cap `maxPixelRatio` (`1.0` / `1.5` / `2.0`).

---

# 11. DEVELOPMENT HISTORY

- **2026-12-23 — Phases 0–5:** Foundation, Physics, Arena, Combat, 6-Player Multiplayer, Match Lifecycle (`6ec5b1a`..`c0ee5fe`).
- **2026-12-23 — Phase 6:** Desktop & Mobile Interface + PWA shell (`3779072`..latest).

---

# 12. PHASE COMPLETION RECORD

- **Phases 0–5:** Completed and pushed to `origin/main`.
- **Phase 6:** Automated build, typecheck, ESLint, and 41/41 tests **PASS**. Ready for user verification and approval to begin Phase 7.

---

# 13. NEXT ACTION

1. Test the responsive UI, Settings modal (try `TOUCH CONTROLS: ALWAYS ON` on desktop or open on a mobile browser), Pause (`Esc`), Fullscreen, and portrait rotate prompt.
2. Approve Phase 6 to begin **Phase 7 — Guest Accounts and Persistence** (PostgreSQL + Prisma models, anonymous guest identity, HttpOnly session cookies, transactional match result persistence, career stats, recovery).
