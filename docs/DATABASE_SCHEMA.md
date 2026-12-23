# IRON DRIFT — Database Schema

## Stack

- **Engine:** PostgreSQL
- **ORM:** Prisma `6.19.3`
- **Schema Path:** `database/prisma/schema.prisma`
- **Migrations Path:** `database/prisma/migrations/`

## Phase 0 Foundation

Only the minimal `Player` seed model (`players` table) is defined in Phase 0 so Prisma validation, client generation, and migration workflows are ready without prematurely locking in later-phase models.

| Model | Table | Phase | Notes |
| --- | --- | --- | --- |
| `Player` | `players` | 0 (seed) | `id`, `displayName`, `isGuest`, `createdAt`, `updatedAt` |

## Planned Models (Phase 7 & Phase 9)

- `PlayerSession`
- `Vehicle`
- `PlayerVehicle`
- `Cosmetic`
- `PlayerInventory`
- `Match`
- `MatchParticipant`
- `PlayerStats`
- `Achievement`
- `PlayerAchievement`
- `Season`
- `LeaderboardEntry`

All completed match persistence will execute inside database transactions. Live simulation ticks are never written to PostgreSQL.
