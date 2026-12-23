# IRON DRIFT — Release Notes (`v0.1.0`)

**Tagline:** SURVIVE. DESTROY. DOMINATE.  
**Release Date:** 2026-12-23  
**Roadmap Completion:** Phases 0–12 implemented.

## Highlights

- **7 Playable Vehicles:** Launch trio (`VIPER`, `BRUISER`, `TITAN`) + 4 expansion rigs (`RAPTOR`, `PHANTOM`, `HAVOC`, `WARDEN`), each with distinct stats, handling, procedural 3D silhouette, and signature ability.
- **4 Arenas & Dynamic Events:** `THE FOUNDRY PIT`, `NEON DISTRICT`, `DUST DEVIL`, and `FROSTBITE` with arena-tuned palettes/lighting/grip modifiers, patrolling blast-shield barriers, rotating hazard zones, and furnace/event cycles.
- **9 Weapons:** Primary Autocannon + 8 pickup weapons (`Homing Rocket`, `Proximity Mine`, `EMP`, `Nano-Repair`, `Tesla Arc`, `Aegis Shield`, `Orbital Strike`, `Gravity Pulse`).
- **5 Game Modes:** `FFA`, `3v3 TDM`, `Core Control`, `Last Car Standing`, and `Chaos Rush`, plus `Ranked FFA`, private room codes, and read-only spectator mode.
- **Authoritative Multiplayer:** Colyseus 0.16 (`30 Hz` fixed simulation / `20 Hz` state sync), local prediction & reconciliation, remote interpolation, reconnection grace window, and anti-cheat validation.
- **Persistence, Progression & Social:** PostgreSQL 16 + Prisma ORM, zero-friction HttpOnly guest sessions, XP/account levels, vehicle mastery, achievements, cosmetic inventory, Season 0, Elo/MMR ranked leaderboards, friends + live presence, parties (max 3), and match replay/highlight viewer.
- **Mobile & PWA:** Landscape touch controls (floating joystick, multi-touch buttons, left-handed mirror, opacity/scale settings), safe-area support, rotate prompt, installable manifest, and split-strategy service worker (`Cache-First` hashed bundles, `Network-First` shell).
- **Production Hardening:** Security headers, HTTP & WS rate limiting, live `/api/metrics` tick profiler, split Vite vendor chunks, multi-stage Dockerfiles, production Compose stack, and GitHub Actions CI.

## Known Limitations

- Expansion arenas (`neon_district`, `dust_devil`, `frostbite`) currently share the Foundry Pit collision layout with distinct palettes, lighting, fog, traction, and hazard profiles.
- Automated headless Chrome visual inspection (`BLK-001`) remains unverified in this environment (`DevToolsActivePort` missing).
- Completed match replays are held in a 20-match in-memory server ring buffer rather than PostgreSQL.
