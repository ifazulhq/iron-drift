import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generatePublicPlayerId, normalizeDisplayName } from "../auth/sessionCrypto.js";
import {
  computeWinRate,
  type MatchResultWriteInput,
  type PersistMatchOutcome,
  type PersistenceStore,
  type PlayerProfileDto,
  type PlayerRecord,
  type PlayerSessionRecord
} from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GENERATED_CLIENT_PATH = path.resolve(
  __dirname,
  "../../../../database/prisma/generated/client/index.js"
);

interface PrismaTxClient {
  match: {
    findUnique(args: { where: { matchUuid: string } }): Promise<{ id: string } | null>;
    create(args: { data: Record<string, unknown> }): Promise<{ id: string }>;
  };
  matchParticipant: {
    createMany(args: { data: Record<string, unknown>[]; skipDuplicates?: boolean }): Promise<unknown>;
  };
  playerStats: {
    upsert(args: {
      where: { playerId: string };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }): Promise<unknown>;
  };
}

interface PrismaClientLike {
  player: {
    create(args: { data: Record<string, unknown> }): Promise<PlayerRecord>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<PlayerRecord>;
    findFirst(args: { where: Record<string, unknown> }): Promise<PlayerRecord | null>;
    findUnique(args: {
      where: Record<string, unknown>;
      include?: Record<string, unknown>;
    }): Promise<
      | (PlayerRecord & {
          stats: {
            totalMatches: number;
            wins: number;
            losses: number;
            kills: number;
            deaths: number;
            assists: number;
            damageDealt: number;
            totalScore: number;
          } | null;
          matches: Array<{
            vehicleId: string;
            team: string;
            score: number;
            kills: number;
            deaths: number;
            assists: number;
            damageDealt: number;
            placement: number;
            won: boolean;
            match: {
              matchUuid: string;
              mode: string;
              arena: string;
              completedAt: Date;
            };
          }>;
        })
      | null
    >;
  };
  playerSession: {
    create(args: { data: Record<string, unknown> }): Promise<PlayerSessionRecord>;
    findUnique(args: { where: { tokenHash: string } }): Promise<PlayerSessionRecord | null>;
    update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
    updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
  $transaction<T>(fn: (tx: PrismaTxClient) => Promise<T>): Promise<T>;
  $disconnect(): Promise<void>;
}

/**
 * PostgreSQL-backed PersistenceStore powered by Prisma ORM.
 * Uses transactional match persistence with `matchUuid` uniqueness to guarantee
 * zero duplicate match results or double-counted player statistics.
 */
export class PrismaPersistenceStore implements PersistenceStore {
  private client: PrismaClientLike | null = null;

  private async getClient(): Promise<PrismaClientLike> {
    if (this.client) return this.client;
    const mod = (await import(pathToFileURL(GENERATED_CLIENT_PATH).href)) as {
      PrismaClient: new () => PrismaClientLike;
    };
    this.client = new mod.PrismaClient();
    return this.client;
  }

  private async allocatePublicPlayerId(db: PrismaClientLike): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = generatePublicPlayerId();
      const hit = await db.player.findUnique({ where: { publicPlayerId: candidate } });
      if (!hit) return candidate;
    }
    return generatePublicPlayerId();
  }

  async createGuestPlayer(displayName: string): Promise<PlayerRecord> {
    const db = await this.getClient();
    const publicPlayerId = await this.allocatePublicPlayerId(db);
    return db.player.create({
      data: {
        displayName,
        publicPlayerId,
        isGuest: true,
        stats: {
          create: {}
        }
      }
    });
  }

  async findPlayerByGoogleSub(googleSub: string): Promise<PlayerRecord | null> {
    const db = await this.getClient();
    return db.player.findUnique({ where: { googleSub } });
  }

  async createGooglePlayer(input: {
    googleSub: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
  }): Promise<PlayerRecord> {
    const db = await this.getClient();
    const publicPlayerId = await this.allocatePublicPlayerId(db);
    return db.player.create({
      data: {
        publicPlayerId,
        displayName: input.displayName,
        googleSub: input.googleSub,
        email: input.email,
        avatarUrl: input.avatarUrl,
        needsUsernameSetup: true,
        isGuest: false,
        stats: {
          create: {}
        }
      }
    });
  }

  async linkGoogleAccount(
    playerId: string,
    input: { googleSub: string; email: string; avatarUrl: string | null }
  ): Promise<PlayerRecord | null> {
    const db = await this.getClient();
    try {
      const existing = await db.player.findUnique({ where: { id: playerId } });
      const publicPlayerId = existing?.publicPlayerId || (await this.allocatePublicPlayerId(db));
      return await db.player.update({
        where: { id: playerId },
        data: {
          publicPlayerId,
          googleSub: input.googleSub,
          email: input.email,
          avatarUrl: input.avatarUrl,
          isGuest: false,
          needsUsernameSetup: true
        }
      });
    } catch {
      return null;
    }
  }

  async isDisplayNameTaken(displayName: string, excludePlayerId?: string): Promise<boolean> {
    const db = await this.getClient();
    const normalized = normalizeDisplayName(displayName);
    const hit = await db.player.findFirst({
      where: {
        AND: [
          excludePlayerId ? { id: { not: excludePlayerId } } : {},
          {
            OR: [
              { displayNameNormalized: normalized },
              { displayName: { equals: displayName, mode: "insensitive" } }
            ]
          }
        ]
      }
    });
    return Boolean(hit);
  }

  async completeUsernameSetup(playerId: string, displayName: string): Promise<PlayerRecord | null> {
    const db = await this.getClient();
    try {
      return await db.player.update({
        where: { id: playerId },
        data: {
          displayName,
          displayNameNormalized: normalizeDisplayName(displayName),
          needsUsernameSetup: false
        }
      });
    } catch {
      return null;
    }
  }

  async createSession(
    playerId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<PlayerSessionRecord> {
    const db = await this.getClient();
    return db.playerSession.create({
      data: { playerId, tokenHash, expiresAt }
    });
  }

  async getSessionByTokenHash(tokenHash: string): Promise<PlayerSessionRecord | null> {
    const db = await this.getClient();
    return db.playerSession.findUnique({ where: { tokenHash } });
  }

  async touchSession(sessionId: string, now: Date): Promise<void> {
    const db = await this.getClient();
    await db.playerSession.update({
      where: { id: sessionId },
      data: { lastSeenAt: now }
    });
  }

  async revokeSession(tokenHash: string, now: Date): Promise<boolean> {
    const db = await this.getClient();
    const res = await db.playerSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now }
    });
    return res.count > 0;
  }

  async updateDisplayName(playerId: string, displayName: string): Promise<PlayerRecord | null> {
    const db = await this.getClient();
    try {
      return await db.player.update({
        where: { id: playerId },
        data: {
          displayName,
          displayNameNormalized: normalizeDisplayName(displayName),
          needsUsernameSetup: false
        }
      });
    } catch {
      return null;
    }
  }

  async getPlayerProfile(playerId: string, recentLimit = 10): Promise<PlayerProfileDto | null> {
    const db = await this.getClient();
    const player = await db.player.findUnique({
      where: { id: playerId },
      include: {
        stats: true,
        matches: {
          orderBy: { createdAt: "desc" },
          take: recentLimit,
          include: {
            match: {
              select: {
                matchUuid: true,
                mode: true,
                arena: true,
                completedAt: true
              }
            }
          }
        }
      }
    });
    if (!player) return null;

    const st = player.stats ?? {
      totalMatches: 0,
      wins: 0,
      losses: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      damageDealt: 0,
      totalScore: 0
    };

    return {
      id: player.id,
      publicPlayerId: player.publicPlayerId ?? null,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl ?? null,
      needsUsernameSetup: Boolean(player.needsUsernameSetup),
      isGuest: player.isGuest,
      accountLevel: player.accountLevel,
      xp: player.xp,
      stats: {
        ...st,
        winRate: computeWinRate(st.wins, st.totalMatches)
      },
      recentMatches: player.matches.map((m) => ({
        matchUuid: m.match.matchUuid,
        mode: m.match.mode,
        arena: m.match.arena,
        vehicleId: m.vehicleId,
        team: m.team,
        score: m.score,
        kills: m.kills,
        deaths: m.deaths,
        assists: m.assists,
        damageDealt: m.damageDealt,
        placement: m.placement,
        won: m.won,
        completedAt: m.match.completedAt.toISOString()
      }))
    };
  }

  async persistCompletedMatch(input: MatchResultWriteInput): Promise<PersistMatchOutcome> {
    const db = await this.getClient();
    try {
      return await db.$transaction(async (tx) => {
        const existing = await tx.match.findUnique({
          where: { matchUuid: input.matchUuid }
        });
        if (existing) {
          return { persisted: false, duplicate: true, matchId: existing.id };
        }

        const created = await tx.match.create({
          data: {
            matchUuid: input.matchUuid,
            mode: input.mode,
            arena: input.arena,
            winnerId: input.winnerId,
            winnerTeam: input.winnerTeam,
            teamAlphaScore: input.teamAlphaScore,
            teamBravoScore: input.teamBravoScore,
            endedInOvertime: input.endedInOvertime,
            durationSeconds: Math.round(input.durationSeconds),
            startedAt: input.startedAt,
            completedAt: input.completedAt
          }
        });

        if (input.participants.length > 0) {
          await tx.matchParticipant.createMany({
            skipDuplicates: true,
            data: input.participants.map((p) => ({
              matchId: created.id,
              playerId: p.playerId,
              vehicleId: p.vehicleId,
              team: p.team,
              score: p.score,
              kills: p.kills,
              deaths: p.deaths,
              assists: p.assists,
              damageDealt: p.damageDealt,
              placement: p.placement,
              won: p.won
            }))
          });

          for (const p of input.participants) {
            await tx.playerStats.upsert({
              where: { playerId: p.playerId },
              create: {
                playerId: p.playerId,
                totalMatches: 1,
                wins: p.won ? 1 : 0,
                losses: p.won ? 0 : 1,
                kills: p.kills,
                deaths: p.deaths,
                assists: p.assists,
                damageDealt: p.damageDealt,
                totalScore: p.score
              },
              update: {
                totalMatches: { increment: 1 },
                wins: { increment: p.won ? 1 : 0 },
                losses: { increment: p.won ? 0 : 1 },
                kills: { increment: p.kills },
                deaths: { increment: p.deaths },
                assists: { increment: p.assists },
                damageDealt: { increment: p.damageDealt },
                totalScore: { increment: p.score }
              }
            });
          }
        }

        return { persisted: true, duplicate: false, matchId: created.id };
      });
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "P2002") {
        return { persisted: false, duplicate: true };
      }
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
      this.client = null;
    }
  }
}
