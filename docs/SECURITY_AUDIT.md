# IRON DRIFT — Security Audit Summary (Phase 12.4)

## Verified Controls

| Domain | Control Implemented | Location |
|---|---|---|
| **Session Security** | 32-byte CSPRNG tokens; SHA-256 hash stored in DB (raw token never persisted); `HttpOnly`, `SameSite=Lax`, `Secure` (in prod) cookies; logout revocation. | `apps/server/src/auth/sessionCrypto.ts` |
| **Input Validation** | Strict sequence monotonicity (rejects stale/duplicate/jump >10,000), rejects `NaN`/`Infinity` poison payloads, clamps throttle/brake/steer, validates vehicle/arena/mode/weapon IDs. | `packages/shared/src/validation/protocol.ts` |
| **Rate Limiting** | Per-session Colyseus limits (`65/s` input, `20/s` action) + per-IP HTTP sliding-window rate limiter (`240/min` `/api/`, `25/min` `/api/auth/guest`). | `apps/server/src/security/httpSecurity.ts`, `ArenaRoom.ts` |
| **HTTP Hardening** | `x-powered-by` disabled, `64kb` JSON payload cap, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` (prod). | `apps/server/src/index.ts`, `httpSecurity.ts` |
| **Authoritative Combat & MMR** | All physics, damage, cooldowns, pickups, kills, assists, XP, achievements, and Elo ratings run strictly server-side; zero client authority over health, score, or outcomes. | `ArenaRoom.ts`, `competitiveStore.ts`, `progressionStore.ts` |
| **Duplicate-Result Protection** | Unique `Match.matchUuid` + transactional `RankedMatchLog` primary key guard prevent replayed matches from double-granting XP or Elo. | `database/prisma/schema.prisma`, `competitiveStore.ts` |
| **Room Access & Spectator Isolation** | Private rooms isolated via `filterBy` (`roomCode` never leaked in `GET /api/rooms`); spectators blocked server-side from `INPUT`, `ACTION`, `SELECT_VEHICLE`, `READY`, `START_MATCH`, and `REMATCH`. | `ArenaRoom.ts`, `index.ts` |
| **Database Safety** | All queries parameterized via Prisma ORM; zero raw SQL string interpolation; `.env` and generated client gitignored. | `prismaStore.ts`, `progressionStore.ts`, `competitiveStore.ts` |
| **Anti-Cheat Telemetry** | Rate-limited suspicious event logger tracks rejected inputs & rate-limit trips without false bans from single noisy packets. | `apps/server/src/monitoring/metrics.ts` |

## Residual Production Considerations

- When scaling horizontally beyond a single Node.js game server instance, migrate `MessageRateLimiter`, `createHttpRateLimiter`, `PresenceTracker`, and the replay ring buffer to a shared Redis backend and configure Colyseus RedisPresence/RedisDriver.
- Restrict `GET /api/metrics` behind an internal network/reverse-proxy ACL or bearer token in public production deployments.
- Consider adding `Content-Security-Policy` headers tuned to your exact production API/WS origins.
