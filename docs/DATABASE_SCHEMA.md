# IRON DRIFT — Database Schema

## Stack

- **Engine:** PostgreSQL 16 (`docker-compose.yml` provided for local dev)
- **ORM:** Prisma `6.19.3`
- **Schema Path:** `database/prisma/schema.prisma`
- **Generated Client:** `database/prisma/generated/client` (gitignored)

## Implemented Models (Phase 7)

| Model | Table | Key Columns & Constraints |
| --- | --- | --- |
| `Player` | `players` | `id`, `displayName`, `isGuest`, `accountLevel`, `xp`, `createdAt`, `updatedAt` |
| `PlayerSession` | `player_sessions` | `tokenHash` **@unique** (SHA-256 hex, raw token never stored), `expiresAt`, `revokedAt`, `lastSeenAt` |
| `Match` | `matches` | `matchUuid` **@unique** (idempotency guard against duplicate results), `mode`, `arena`, `winnerId`, `winnerTeam`, team scores, `endedInOvertime`, `durationSeconds` |
| `MatchParticipant` | `match_participants` | `@@unique([matchId, playerId])`, `vehicleId`, `team`, `score`, `kills`, `deaths`, `assists`, `damageDealt`, `placement`, `won` |
| `PlayerStats` | `player_stats` | `playerId` **@id**, `totalMatches`, `wins`, `losses`, `kills`, `deaths`, `assists`, `damageDealt`, `totalScore` |

## Session Security

- Raw cookie tokens are 32-byte CSPRNG `base64url` strings.
- Only SHA-256 hex digests are stored in `player_sessions.tokenHash`.
- Cookies use `HttpOnly; SameSite=Lax; Path=/` (plus `Secure` in production) with 30-day TTL.
- Completed match persistence executes inside `prisma.$transaction(...)` and ignores duplicate `matchUuid` writes cleanly (`P2002`).

## Planned Models (Phases 8–10)

- `Vehicle`, `PlayerVehicle`, `Cosmetic`, `PlayerInventory`
- `Achievement`, `PlayerAchievement`, `Season`, `LeaderboardEntry`
