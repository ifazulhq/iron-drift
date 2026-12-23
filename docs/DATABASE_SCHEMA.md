# IRON DRIFT — Database Schema

## Stack

- **Engine:** PostgreSQL 16 (`docker-compose.yml` provided for local dev)
- **ORM:** Prisma `6.19.3`
- **Schema Path:** `database/prisma/schema.prisma`
- **Generated Client:** `database/prisma/generated/client` (gitignored)

## Applied Migrations
- `20261223101217_init_guest_persistence`
- `20261223105730_add_progression_models`
- `20261223110727_add_social_models`

## Complete Models (Phases 7–10)

| Model | Table | Key Columns & Constraints |
| --- | --- | --- |
| `Player` | `players` | `id`, `displayName`, `isGuest`, `accountLevel`, `xp` |
| `PlayerSession` | `player_sessions` | `tokenHash` **@unique** (SHA-256 hex), `expiresAt`, `revokedAt`, `lastSeenAt` |
| `Match` | `matches` | `matchUuid` **@unique** (idempotency guard), `mode`, `arena`, `winnerId`, `winnerTeam`, scores |
| `MatchParticipant` | `match_participants` | `@@unique([matchId, playerId])`, `vehicleId`, `team`, `score`, `kills`, `deaths`, `assists`, `damageDealt`, `placement`, `won` |
| `PlayerStats` | `player_stats` | `playerId` **@id**, lifetime matches, wins, losses, kills, deaths, assists, damage, score |
| `Vehicle` | `vehicles` | Launch vehicle catalog (`viper`, `bruiser`, `titan`) |
| `PlayerVehicle` | `player_vehicles` | `@@id([playerId, vehicleId])`, `xp`, `masteryLevel`, `unlocked` |
| `Cosmetic` | `cosmetics` | Cosmetic catalog across paint, wheels, decal, bodyKit, underglow, exhaust |
| `PlayerInventory` | `player_inventory` | `@@id([playerId, cosmeticId])`, `source`, `unlockedAt` |
| `Achievement` | `achievements` | Achievement catalog (`8` launch achievements) |
| `PlayerAchievement` | `player_achievements` | `@@id([playerId, achievementId])`, `progress`, `unlockedAt` |
| `Season` | `seasons` | Active season metadata (`season-0` / `foundry-ignition`) |
| `LeaderboardEntry` | `leaderboard_entries` | `@@id([seasonId, playerId])`, `rating`, `wins`, `kills`, `matches` (indexed `[seasonId, rating DESC]`) |
| `Friendship` | `friendships` | `@@unique([requesterId, addresseeId])`, `status` (`pending` / `accepted` / `blocked`) |
| `Party` | `parties` | `code` **@unique**, `hostId`, `maxSize` (default `3`) |
| `PartyMember` | `party_members` | `@@id([partyId, playerId])`, `playerId` **@unique** (one active party per player) |
| `RankedMatchLog` | `ranked_match_logs` | `matchUuid` **@id**, `seasonId`, `processedAt` (duplicate-result MMR guard) |
