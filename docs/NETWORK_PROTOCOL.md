# IRON DRIFT — Network Protocol

## Transport & Stack

- **Library:** Colyseus `0.16.x` (`@colyseus/core@0.16.26`, `@colyseus/ws-transport@0.16.5`, `@colyseus/schema@3.0.76`, `colyseus.js@0.16.22`)
- **Transport:** WebSockets (`ws://` local dev / `wss://` production)
- **HTTP Companion Endpoints:**
  - `GET /health` — Server readiness, version, uptime, simulation & sync rates
  - `GET /api/meta` — Public metadata (game name, tagline, arena, launch vehicle IDs)

## Authoritative Rates

| Parameter | Value |
| --- | --- |
| Server simulation tick | 30 Hz (`33.33ms` fixed timestep) |
| State broadcast (`patchRate`) | 20 Hz (`50ms`) |
| Client initial interpolation buffer | 100 ms (`SnapshotInterpolator`) |
| Max bounded extrapolation | 150 ms |
| Max players per room | 6 |
| Disconnect reconnection window | 20 seconds |

## Registered Rooms

- `foundation` (`FoundationRoom`): Phase 0 structural smoke room.
- `arena` (`ArenaRoom`): Authoritative 6-player combat room for **THE FOUNDRY PIT**.

## Messages (`NET_MESSAGES` in `@iron-drift/shared`)

### Client → Server
| Message | Payload | Validation / Rate Limit |
| --- | --- | --- |
| `input` | `{ seq, throttle, brake, steer, drift, boost, firePrimary }` | Strictly monotonic integer `seq`, rejects `NaN`/non-finite values, clamped bounds, max `65/s` |
| `action` | `{ kind: "fire_special" \| "use_ability" }` | Server checks alive state, weapon ownership & cooldowns, max `20/s` |
| `select_vehicle` | `{ vehicleId: "viper" \| "bruiser" \| "titan" }` | Strict whitelist |
| `ping` | `{ clientTimeMs }` | Replies immediately with `pong` |

### Server → Client
| Message | Payload |
| --- | --- |
| `pong` | `{ clientTimeMs, serverTimeMs }` |
| `explosion` | `{ kind, x, y, z, radius, ownerId }` |
| `hit` | `{ kind, attackerId, targetId, damage, x, y, z }` |
| `elimination` | `{ victimId, victimName, killerId, killerName, assistIds, source }` |
| `boost_pad` | `{ playerId, padId }` |
| `pickup` | `{ playerId, pickupId, weaponId }` |

## State Schema (`ArenaState`)
- Room metadata: `phase`, `arena`, `maxPlayers`, `tick`, `serverTimeMs`, `furnacePhase`, `furnaceCountdown`
- `players` (`MapSchema<PlayerSchema>`): physics, visual lean/steer, boost, HP/alive, weapon/ability/debuffs, score/K/D/A, `lastAckSeq`, `connected`
- `projectiles` (`MapSchema<ProjectileSchema>`): autocannon bolts & homing rockets
- `mines` (`MapSchema<MineSchema>`): armed & arming proximity mines
- `pickups` (`MapSchema<PickupSchema>`): 8 Foundry Pit pads & availability state
