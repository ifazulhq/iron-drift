# IRON DRIFT — Network Protocol

## Transport & Stack

- **Library:** Colyseus `0.16.x` (`@colyseus/core`, `@colyseus/ws-transport`, `@colyseus/schema`, `colyseus.js`)
- **Transport:** WebSockets over `ws://` (local dev) / `wss://` (production)
- **HTTP Companion Endpoints:**
  - `GET /health` — Server readiness, version, uptime, simulation & sync rates
  - `GET /api/meta` — Public metadata (game name, tagline, arena, launch vehicle IDs)

## Target Rates

| Parameter | Value |
| --- | --- |
| Server simulation tick | 30 Hz (`33.33ms` fixed timestep) |
| State broadcast rate | 20 Hz |
| Client initial interpolation buffer | 100 ms |
| Max players per room | 6 |

## Phase 0 Rooms

- `foundation` (`FoundationRoom`): Structural verification room exposing `phase`, `arena`, and `maxPlayers` schema fields. No gameplay messages are processed yet.

## Planned Protocol (Phase 4 & 5)

- Input frames with sequence numbers for server reconciliation
- Authoritative match lifecycle state (`WAITING`, `COUNTDOWN`, `ACTIVE`, `OVERTIME`, `RESULTS`, `DISPOSED`)
- Server-validated combat, weapon cooldown, pickup collection, and respawn events
- Reconnection token handling and rate limiting
