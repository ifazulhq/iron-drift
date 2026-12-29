# IRON DRIFT

**SURVIVE. DESTROY. DOMINATE.**

Realistic 3D multiplayer vehicular arena combat built for desktop and mobile browsers (PlayCanvas WebGL 2, TypeScript, Colyseus 0.16, PostgreSQL + Prisma, installable PWA).

---

## Play Live

**Live URL:** https://iron-drift-nine.vercel.app

[![Play IRON DRIFT Live](https://img.shields.io/badge/PLAY_LIVE-iron--drift--nine.vercel.app-FF243B?style=for-the-badge)](https://iron-drift-nine.vercel.app)

- **Works out of the box on Vercel:** BootSplash & 3D Garage showroom, full vehicle customization, **Solo Practice**, and complete 6-car **Offline VS AI** across all **4 arenas** and **5 game modes**.
- **Online Multiplayer, Google Sign-In, Leaderboards & Friends:** Requires the stateful Colyseus WebSocket server (`apps/server`) + PostgreSQL 16 running on a container/VPS host (e.g. Railway, Render, Fly.io, or Docker Compose). See [Deployment](#deployment) below.

---

## Features

- **7 Distinct Armored Vehicles (`1–7` quick-switch):** `Viper`, `Bruiser`, `Titan`, `Raptor`, `Phantom`, `Havoc`, and `Warden` — each with unique handling, stats, GLB bodywork, exact headlamp mounts, suspension/drift physics, damage smoke/fire, and a signature `[Q]` ability.
- **4 Photorealistic Arenas:**
  - **The Foundry Pit** — molten steel smelter & Furnace Surge (`45s` cycle / `30 DPS`)
  - **Neon District** — rain-slick megablock & Grid Overload (`38s` cycle / `24 DPS`)
  - **Dust Devil** — scorched canyon quarry & Sandstorm Vortex (`42s` cycle / `20 DPS`)
  - **Frostbite** — glacial depot & Cryo Whiteout (`40s` cycle / `26 DPS`)
- **5 Game Modes + Ranked & Events:** Free For All, 3v3 Team Deathmatch, Core Control (`300 pts`), Last Car Standing (no respawns), Chaos Rush (`2×` score), Ranked Elo/MMR, Private Rooms with shareable `?join=CODE` invite links, Spectator Mode (`PREV`/`NEXT`), and full 6-car **Offline VS AI**.
- **Combat & Arena VFX:** Autocannon (`LMB`/`J`), homing rockets, proximity mines, EMP blasts, nano-repair, shockwave concussion camera shake, scorch craters, live pickup power-up auras, and full 1:1 obstacle collisions across bunkers, guardrails, barriers, oil drums, floodlights, and biome boulders.
- **Modern Motorsport UI & Audio:** Real-progress `BootSplash` → `ENTER GARAGE` corrugated steel shutter spark reveal + 3D low-to-hero camera sweep, live octagonal radar minimap, overhead player nameplates, sanitized `ALL`/`TEAM` live match chat (`T`/`Enter`), 3D `3 → 2 → 1 → BEGIN` countdown & podium finish banners, procedural hard-rock menu soundtrack (`MenuMusic`), separate Music & SFX volume sliders, and full mobile landscape touch controls.
- **Accounts, Social & Persistence:** Google Sign-In + seamless guest upgrade, unique usernames & copyable `ID-XXXXXX` Player IDs, live player search, friend requests, party squads (max 3), active presence heartbeats, Elo leaderboards, and match replay viewer.
- **Graphics & Resilience:** `Low` / `Medium` / `High` / `Ultra` presets, PlayCanvas `2.25.0` HDR `CameraFrame` (cascaded shadows, SSAO, planar reflections, selective bloom, volumetric fog, biome weather, AGX punchy grading), adaptive DPR scaling, `webglcontextlost` recovery overlay, and offline-capable PWA.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Client (`apps/web`)** | PlayCanvas `2.25.0` (WebGL 2), TypeScript `5.9`, Vite `6.4`, self-hosted `Barlow Condensed` & `Inter`, Web Audio procedural SFX & soundtrack, Service Worker PWA |
| **Server (`apps/server`)** | Node.js `>=20.11`, Express, Colyseus `0.16` (`30 Hz` authoritative sim / `20 Hz` patch sync), cookie-verified `onAuth`, RS256 Google JWKS verifier, rate limiting & security headers |
| **Database (`database/prisma`)** | PostgreSQL 16, Prisma ORM `6.19` |
| **Shared (`packages/*`)** | `@iron-drift/shared` (deterministic physics, AI driver, combat, modes, arenas, cosmetics, validation), `@iron-drift/ui` (settings & presets), `@iron-drift/assets` (asset manifest & licensing) |
| **Tooling & QA** | pnpm workspaces, strict TypeScript, ESLint, Vitest (`31` suites / `125` tests incl. real 6-player & 18-client load tests) |

---

## Repository Structure

```text
iron-drift/
  apps/
    web/            # PlayCanvas 3D client & installable PWA (Vercel deploy target)
    server/         # Authoritative Colyseus 0.16 server (Docker / container host)
  packages/
    shared/         # Deterministic physics, AI, combat, arenas, cosmetics & protocol
    ui/             # Shared graphics presets & control settings
    assets/         # Asset manifest & CC0 / CC BY 4.0 licensing metadata
  database/
    prisma/         # Prisma schema & migrations
  tests/            # Unit, multiplayer integration, and load/tick benchmarks
  docs/             # Specs, roadmap, security audit, deployment & status tracker
  vercel.json       # Monorepo build, headers & SPA routing config for Vercel
  docker-compose.prod.yml
```

---

## Local Development

1. **Prerequisites:** Node.js `>= 20.11`, `pnpm` (or `corepack pnpm`), and PostgreSQL 16 (optional for Offline VS AI / Solo Practice; required for accounts, leaderboards, and persistence).
2. **Environment:** Copy `.env.example` to `.env` at the **monorepo root** (never commit `.env` or secrets):
   ```powershell
   Copy-Item .env.example .env
   ```
3. **Install dependencies:**
   ```powershell
   corepack pnpm install
   ```
4. **Build shared packages:**
   ```powershell
   corepack pnpm run build:packages
   ```
5. **Run database migrations (optional, when PostgreSQL is running):**
   ```powershell
   corepack pnpm run db:generate
   corepack pnpm run db:migrate:dev
   ```
6. **Start development servers:**
   ```powershell
   corepack pnpm run dev
   ```
   - Web Client: `http://localhost:5173`
   - Colyseus Server: `http://localhost:2567` (health check: `/health`)

---

## Deployment

### Frontend (Vercel)
`vercel.json` builds `@iron-drift/ui`, `@iron-drift/shared`, `@iron-drift/assets`, and `@iron-drift/web` and serves `apps/web/dist` as a static PWA.
- **No env vars required** for Solo Practice, Garage, and full 6-car Offline VS AI.
- Once your backend server is live, add these **build-time** Environment Variables in **Vercel → Project Settings → Environment Variables**, then redeploy:
  - `VITE_SERVER_HTTP_URL` — e.g. `https://api.yourdomain.com`
  - `VITE_SERVER_WS_URL` — e.g. `wss://api.yourdomain.com`
  - `VITE_GOOGLE_CLIENT_ID` — your Google OAuth 2.0 Web Client ID

### Backend & Database (Stateful Container / VPS)
Because Colyseus runs persistent `30 Hz` WebSocket game rooms in memory, host `apps/server` + PostgreSQL 16 with Docker (`docker-compose.prod.yml` / `Dockerfile.server`) or a container host (Railway, Render, Fly.io, VPS). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md).

> **Cookie note:** Production sessions use `HttpOnly; SameSite=Lax; Secure`. Keeping the web app and API/WS behind one domain (or reverse-proxy path) ensures login cookies work seamlessly with `ArenaRoom.onAuth`. If hosting frontend and backend on unrelated domains, configure `SameSite=None; Secure` over HTTPS and add the Vercel origin to `CORS_ORIGINS` and Google Cloud Console's Authorized JavaScript origins.

---

## Scripts

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start shared watch, Colyseus server, and PlayCanvas web client |
| `pnpm run build` | Build shared packages, server, and web client for production |
| `pnpm run typecheck` | Run strict TypeScript checks across all 5 workspace projects |
| `pnpm run lint` | Run ESLint across the repository |
| `pnpm test` | Run Vitest unit, multiplayer, and performance load tests |
| `pnpm run db:validate` | Validate Prisma schema |
| `pnpm run db:migrate:deploy` | Apply Prisma migrations in production |

---

## Documentation

- [docs/MASTER_SPEC.md](docs/MASTER_SPEC.md) — Product specification
- [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) — 13-phase roadmap
- [docs/VISUAL_TRANSFORMATION_SPEC.md](docs/VISUAL_TRANSFORMATION_SPEC.md) — Visual upgrade specification
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Production deployment guide
- [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) — Security hardening notes
- [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) — Verified status & test log
