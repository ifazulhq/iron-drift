import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  ACHIEVEMENT_DEFS,
  ACTIVE_SEASON,
  BODY_KIT_OPTIONS,
  DECAL_OPTIONS,
  EXHAUST_OPTIONS,
  LAUNCH_VEHICLE_IDS,
  MASTERY_REWARDS,
  PAINT_OPTIONS,
  SEASON_CHALLENGES,
  UNDERGLOW_OPTIONS,
  VEHICLE_IDS,
  WHEEL_OPTIONS,
  computeLevelFromXp,
  computeMasteryFromXp,
  computeMatchXp,
  evaluateNewAchievements,
  getAchievementMetricValue,
  getVehicleConfig,
  type LevelProgress,
  type VehicleId
} from "@iron-drift/shared";
import type { MatchResultWriteInput } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GENERATED_CLIENT_PATH = path.resolve(
  __dirname,
  "../../../../database/prisma/generated/client/index.js"
);

export interface ProgressionSummaryDto {
  readonly accountLevel: LevelProgress;
  readonly mastery: ReadonlyArray<{
    readonly vehicleId: VehicleId;
    readonly displayName: string;
    readonly progress: LevelProgress;
  }>;
  readonly achievements: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly progress: number;
    readonly target: number;
    readonly xpReward: number;
    readonly unlocked: boolean;
    readonly unlockedAt: string | null;
    readonly rewardCosmeticId: string | null;
  }>;
  readonly ownedCosmetics: ReadonlyArray<{
    readonly cosmeticId: string;
    readonly source: string;
    readonly unlockedAt: string;
  }>;
  readonly season: {
    readonly id: string;
    readonly name: string;
    readonly challenges: ReadonlyArray<{
      readonly id: string;
      readonly title: string;
      readonly progress: number;
      readonly target: number;
      readonly xpReward: number;
      readonly completed: boolean;
    }>;
  };
}

interface DynamicDb {
  vehicle: {
    upsert(args: Record<string, unknown>): Promise<unknown>;
  };
  cosmetic: {
    upsert(args: Record<string, unknown>): Promise<unknown>;
  };
  achievement: {
    upsert(args: Record<string, unknown>): Promise<unknown>;
  };
  season: {
    upsert(args: Record<string, unknown>): Promise<unknown>;
  };
  player: {
    findUnique(args: Record<string, unknown>): Promise<{
      id: string;
      xp: number;
      accountLevel: number;
      stats: {
        totalMatches: number;
        wins: number;
        kills: number;
        assists: number;
        damageDealt: number;
      } | null;
      vehicles: Array<{ vehicleId: string; xp: number; masteryLevel: number }>;
      achievements: Array<{ achievementId: string; progress: number; unlockedAt: Date }>;
      inventory: Array<{ cosmeticId: string; source: string; unlockedAt: Date }>;
    } | null>;
    update(args: Record<string, unknown>): Promise<unknown>;
  };
  playerVehicle: {
    findUnique(args: Record<string, unknown>): Promise<{ xp: number; masteryLevel: number } | null>;
    upsert(args: Record<string, unknown>): Promise<{ xp: number; masteryLevel: number }>;
  };
  playerAchievement: {
    findMany(args: Record<string, unknown>): Promise<Array<{ achievementId: string }>>;
    createMany(args: Record<string, unknown>): Promise<unknown>;
  };
  playerInventory: {
    createMany(args: Record<string, unknown>): Promise<unknown>;
  };
  playerStats: {
    findUnique(args: Record<string, unknown>): Promise<{
      totalMatches: number;
      wins: number;
      kills: number;
      assists: number;
      damageDealt: number;
    } | null>;
  };
  $disconnect(): Promise<void>;
}

const DEFAULT_COSMETIC_IDS = [
  "paint:gunmetal",
  "wheels:steel",
  "decal:standard",
  "bodyKit:stock",
  "underglow:default",
  "exhaust:plasma"
] as const;

export class ProgressionStore {
  private client: DynamicDb | null = null;

  private async getClient(): Promise<DynamicDb> {
    if (this.client) return this.client;
    const mod = (await import(pathToFileURL(GENERATED_CLIENT_PATH).href)) as {
      PrismaClient: new () => DynamicDb;
    };
    this.client = new mod.PrismaClient();
    return this.client;
  }

  /**
   * Idempotently seeds vehicles, cosmetics, achievements, and active season rows.
   */
  async seedReferenceData(): Promise<void> {
    const db = await this.getClient();

    for (const id of VEHICLE_IDS) {
      const cfg = getVehicleConfig(id);
      const isLaunch = (LAUNCH_VEHICLE_IDS as readonly string[]).includes(id);
      await db.vehicle.upsert({
        where: { id },
        create: { id, displayName: cfg.displayName, role: cfg.role, isLaunch },
        update: { displayName: cfg.displayName, role: cfg.role, isLaunch }
      });
    }

    const categories = [
      ["paint", PAINT_OPTIONS],
      ["wheels", WHEEL_OPTIONS],
      ["decal", DECAL_OPTIONS],
      ["bodyKit", BODY_KIT_OPTIONS],
      ["underglow", UNDERGLOW_OPTIONS],
      ["exhaust", EXHAUST_OPTIONS]
    ] as const;

    for (const [category, list] of categories) {
      for (const opt of list) {
        const cid = `${category}:${opt.id}`;
        const defaultUnlocked = (DEFAULT_COSMETIC_IDS as readonly string[]).includes(cid);
        await db.cosmetic.upsert({
          where: { id: cid },
          create: { id: cid, category, name: opt.name, hex: opt.hex, defaultUnlocked },
          update: { name: opt.name, hex: opt.hex, defaultUnlocked }
        });
      }
    }

    for (const ach of ACHIEVEMENT_DEFS) {
      await db.achievement.upsert({
        where: { id: ach.id },
        create: {
          id: ach.id,
          title: ach.title,
          description: ach.description,
          target: ach.target,
          xpReward: ach.xpReward
        },
        update: {
          title: ach.title,
          description: ach.description,
          target: ach.target,
          xpReward: ach.xpReward
        }
      });
    }

    await db.season.upsert({
      where: { id: ACTIVE_SEASON.id },
      create: {
        id: ACTIVE_SEASON.id,
        slug: ACTIVE_SEASON.slug,
        name: ACTIVE_SEASON.name,
        isActive: true
      },
      update: { name: ACTIVE_SEASON.name, isActive: true }
    });
  }

  /**
   * Grants server-validated match XP, vehicle mastery XP, newly unlocked achievements,
   * and milestone cosmetic rewards after a non-duplicate match persists.
   */
  async grantMatchRewards(input: MatchResultWriteInput): Promise<void> {
    const db = await this.getClient();

    for (const p of input.participants) {
      const matchXp = computeMatchXp(p.kills, p.assists, p.damageDealt, p.won);
      const vehicleId: VehicleId = (VEHICLE_IDS as readonly string[]).includes(p.vehicleId)
        ? (p.vehicleId as VehicleId)
        : "bruiser";

      const existingPlayer = await db.player.findUnique({
        where: { id: p.playerId },
        include: {
          stats: true,
          vehicles: true,
          achievements: true,
          inventory: true
        }
      });
      if (!existingPlayer) continue;

      // Vehicle mastery upsert
      const prevVehicle = await db.playerVehicle.findUnique({
        where: { playerId_vehicleId: { playerId: p.playerId, vehicleId } }
      });
      const nextVehicleXp = (prevVehicle?.xp ?? 0) + matchXp.total;
      const nextMastery = computeMasteryFromXp(nextVehicleXp).level;
      await db.playerVehicle.upsert({
        where: { playerId_vehicleId: { playerId: p.playerId, vehicleId } },
        create: {
          playerId: p.playerId,
          vehicleId,
          xp: nextVehicleXp,
          masteryLevel: nextMastery,
          unlocked: true
        },
        update: {
          xp: nextVehicleXp,
          masteryLevel: nextMastery
        }
      });

      const stats = existingPlayer.stats ?? {
        totalMatches: 0,
        wins: 0,
        kills: 0,
        assists: 0,
        damageDealt: 0
      };

      const prelimLevel = computeLevelFromXp(existingPlayer.xp + matchXp.total).level;
      const alreadyUnlocked = new Set(existingPlayer.achievements.map((a) => a.achievementId));

      const metrics = {
        matches: stats.totalMatches,
        wins: stats.wins,
        kills: stats.kills,
        assists: stats.assists,
        damageDealt: stats.damageDealt,
        accountLevel: prelimLevel
      };

      const newlyUnlocked = evaluateNewAchievements(metrics, alreadyUnlocked);
      const bonusXp = newlyUnlocked.reduce((acc, a) => acc + a.xpReward, 0);
      const finalXp = existingPlayer.xp + matchXp.total + bonusXp;
      const finalLevel = computeLevelFromXp(finalXp).level;

      await db.player.update({
        where: { id: p.playerId },
        data: { xp: finalXp, accountLevel: finalLevel }
      });

      if (newlyUnlocked.length > 0) {
        await db.playerAchievement.createMany({
          skipDuplicates: true,
          data: newlyUnlocked.map((a) => ({
            playerId: p.playerId,
            achievementId: a.id,
            progress: a.target
          }))
        });
      }

      // Collect cosmetic rewards (defaults + achievements + mastery milestones)
      const cosmeticGrants: Array<{ playerId: string; cosmeticId: string; source: string }> = [
        ...DEFAULT_COSMETIC_IDS.map((cid) => ({
          playerId: p.playerId,
          cosmeticId: cid,
          source: "default"
        }))
      ];
      for (const a of newlyUnlocked) {
        if (a.rewardCosmeticId) {
          cosmeticGrants.push({
            playerId: p.playerId,
            cosmeticId: a.rewardCosmeticId,
            source: `achievement:${a.id}`
          });
        }
      }
      const vehicleMilestones = MASTERY_REWARDS[vehicleId];
      for (const [lvlStr, cid] of Object.entries(vehicleMilestones)) {
        if (nextMastery >= Number(lvlStr)) {
          cosmeticGrants.push({
            playerId: p.playerId,
            cosmeticId: cid,
            source: `mastery:${vehicleId}:${lvlStr}`
          });
        }
      }

      await db.playerInventory.createMany({
        skipDuplicates: true,
        data: cosmeticGrants
      });
    }
  }

  async getPlayerProgression(playerId: string): Promise<ProgressionSummaryDto | null> {
    const db = await this.getClient();
    const player = await db.player.findUnique({
      where: { id: playerId },
      include: {
        stats: true,
        vehicles: true,
        achievements: true,
        inventory: true
      }
    });
    if (!player) return null;

    const stats = player.stats ?? {
      totalMatches: 0,
      wins: 0,
      kills: 0,
      assists: 0,
      damageDealt: 0
    };
    const accountLevel = computeLevelFromXp(player.xp);
    const metrics = {
      matches: stats.totalMatches,
      wins: stats.wins,
      kills: stats.kills,
      assists: stats.assists,
      damageDealt: stats.damageDealt,
      accountLevel: accountLevel.level
    };

    const vehicleMap = new Map(player.vehicles.map((v) => [v.vehicleId, v]));
    const unlockedMap = new Map(player.achievements.map((a) => [a.achievementId, a]));

    return {
      accountLevel,
      mastery: VEHICLE_IDS.map((vid) => {
        const cfg = getVehicleConfig(vid);
        const pv = vehicleMap.get(vid);
        return {
          vehicleId: vid,
          displayName: cfg.displayName,
          progress: computeMasteryFromXp(pv?.xp ?? 0)
        };
      }),
      achievements: ACHIEVEMENT_DEFS.map((def) => {
        const row = unlockedMap.get(def.id);
        const rawProgress = getAchievementMetricValue(metrics, def.metric);
        return {
          id: def.id,
          title: def.title,
          description: def.description,
          progress: Math.min(def.target, rawProgress),
          target: def.target,
          xpReward: def.xpReward,
          unlocked: Boolean(row),
          unlockedAt: row ? row.unlockedAt.toISOString() : null,
          rewardCosmeticId: def.rewardCosmeticId ?? null
        };
      }),
      ownedCosmetics: player.inventory.map((item) => ({
        cosmeticId: item.cosmeticId,
        source: item.source,
        unlockedAt: item.unlockedAt.toISOString()
      })),
      season: {
        id: ACTIVE_SEASON.id,
        name: ACTIVE_SEASON.name,
        challenges: SEASON_CHALLENGES.map((c) => {
          const val = metrics[c.metric];
          return {
            id: c.id,
            title: c.title,
            progress: Math.min(c.target, val),
            target: c.target,
            xpReward: c.xpReward,
            completed: val >= c.target
          };
        })
      }
    };
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
      this.client = null;
    }
  }
}
