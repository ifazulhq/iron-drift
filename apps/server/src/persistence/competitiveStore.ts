import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  ACTIVE_SEASON,
  COMPETITIVE_CONSTANTS,
  canJoinParty,
  computeRankedRatingDeltas,
  generateRoomCode,
  getRankInfo,
  sanitizeInviteCode,
  type LeaderboardQuery,
  type RankInfo
} from "@iron-drift/shared";
import type { MatchResultWriteInput } from "./types.js";
import type { PresenceSnapshot } from "../presence/presenceTracker.js";
import { normalizeDisplayName, normalizePlayerIdQuery } from "../auth/sessionCrypto.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GENERATED_CLIENT_PATH = path.resolve(
  __dirname,
  "../../../../database/prisma/generated/client/index.js"
);

export interface LeaderboardEntryDto {
  readonly rank: number;
  readonly playerId: string;
  readonly displayName: string;
  readonly accountLevel: number;
  readonly seasonId: string;
  readonly rating: number;
  readonly rankInfo: RankInfo;
  readonly wins: number;
  readonly kills: number;
  readonly matches: number;
}

export interface LeaderboardResponseDto {
  readonly scope: "global" | "season";
  readonly seasonId: string;
  readonly seasonName: string;
  readonly page: number;
  readonly limit: number;
  readonly totalCount: number;
  readonly totalPages: number;
  readonly entries: readonly LeaderboardEntryDto[];
}

export interface FriendEntryDto {
  readonly friendshipId: string;
  readonly playerId: string;
  readonly publicPlayerId?: string | null;
  readonly displayName: string;
  readonly avatarUrl?: string | null;
  readonly accountLevel: number;
  readonly presence: PresenceSnapshot;
}

export interface PlayerSearchResultDto {
  readonly playerId: string;
  readonly publicPlayerId: string | null;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly accountLevel: number;
  readonly presence: PresenceSnapshot;
}

export interface FriendsPayloadDto {
  readonly friends: readonly FriendEntryDto[];
  readonly incoming: readonly FriendEntryDto[];
  readonly outgoing: readonly FriendEntryDto[];
}

export interface PartyMemberDto {
  readonly playerId: string;
  readonly displayName: string;
  readonly accountLevel: number;
  readonly isHost: boolean;
  readonly presence: PresenceSnapshot;
}

export interface PartyDto {
  readonly id: string;
  readonly code: string;
  readonly hostId: string;
  readonly maxSize: number;
  readonly members: readonly PartyMemberDto[];
}

export type SocialOpResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly status: number; readonly error: string };

interface DynamicCompetitiveDb {
  player: {
    findFirst(args: Record<string, unknown>): Promise<{
      id: string;
      publicPlayerId?: string | null;
      displayName: string;
      avatarUrl?: string | null;
      accountLevel: number;
    } | null>;
    findUnique(args: Record<string, unknown>): Promise<{
      id: string;
      publicPlayerId?: string | null;
      displayName: string;
      avatarUrl?: string | null;
      accountLevel: number;
    } | null>;
    findMany(args: Record<string, unknown>): Promise<Array<{
      id: string;
      publicPlayerId?: string | null;
      displayName: string;
      avatarUrl?: string | null;
      accountLevel: number;
    }>>;
  };
  season: {
    upsert(args: Record<string, unknown>): Promise<unknown>;
  };
  rankedMatchLog: {
    findUnique(args: Record<string, unknown>): Promise<{ matchUuid: string } | null>;
    create(args: Record<string, unknown>): Promise<unknown>;
  };
  leaderboardEntry: {
    findMany(args: Record<string, unknown>): Promise<Array<{
      seasonId: string;
      playerId: string;
      rating: number;
      wins: number;
      kills: number;
      matches: number;
      player: { id: string; displayName: string; accountLevel: number };
    }>>;
    findUnique(args: Record<string, unknown>): Promise<{
      seasonId: string;
      playerId: string;
      rating: number;
      wins: number;
      kills: number;
      matches: number;
    } | null>;
    upsert(args: Record<string, unknown>): Promise<unknown>;
    count(args?: Record<string, unknown>): Promise<number>;
  };
  friendship: {
    findFirst(args: Record<string, unknown>): Promise<{
      id: string;
      requesterId: string;
      addresseeId: string;
      status: string;
    } | null>;
    findUnique(args: Record<string, unknown>): Promise<{
      id: string;
      requesterId: string;
      addresseeId: string;
      status: string;
    } | null>;
    findMany(args: Record<string, unknown>): Promise<Array<{
      id: string;
      requesterId: string;
      addresseeId: string;
      status: string;
      requester: { id: string; displayName: string; accountLevel: number };
      addressee: { id: string; displayName: string; accountLevel: number };
    }>>;
    create(args: Record<string, unknown>): Promise<{ id: string; status: string }>;
    update(args: Record<string, unknown>): Promise<{ id: string; status: string }>;
    delete(args: Record<string, unknown>): Promise<unknown>;
    deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
  };
  party: {
    findUnique(args: Record<string, unknown>): Promise<{
      id: string;
      code: string;
      hostId: string;
      maxSize: number;
      members: Array<{
        playerId: string;
        joinedAt: Date;
        player: { id: string; displayName: string; accountLevel: number };
      }>;
    } | null>;
    create(args: Record<string, unknown>): Promise<{ id: string; code: string; hostId: string; maxSize: number }>;
    update(args: Record<string, unknown>): Promise<unknown>;
    delete(args: Record<string, unknown>): Promise<unknown>;
  };
  partyMember: {
    findUnique(args: Record<string, unknown>): Promise<{ partyId: string; playerId: string } | null>;
    create(args: Record<string, unknown>): Promise<unknown>;
    delete(args: Record<string, unknown>): Promise<unknown>;
  };
  $transaction<T>(fn: (tx: DynamicCompetitiveDb) => Promise<T>): Promise<T>;
  $disconnect(): Promise<void>;
}

export class CompetitiveStore {
  private client: DynamicCompetitiveDb | null = null;

  private async getClient(): Promise<DynamicCompetitiveDb> {
    if (this.client) return this.client;
    const mod = (await import(pathToFileURL(GENERATED_CLIENT_PATH).href)) as {
      PrismaClient: new () => DynamicCompetitiveDb;
    };
    this.client = new mod.PrismaClient();
    return this.client;
  }

  /**
   * Server-authoritative transactional ranked MMR update with duplicate-match protection.
   * Only processes ranked matches with at least 2 persistent participants.
   */
  async applyRankedMatchResults(input: MatchResultWriteInput): Promise<{ applied: boolean; duplicate: boolean }> {
    if (!input.isRanked) {
      return { applied: false, duplicate: false };
    }
    if (input.participants.length < COMPETITIVE_CONSTANTS.RANKED_MIN_PLAYERS) {
      return { applied: false, duplicate: false };
    }

    const db = await this.getClient();
    return db.$transaction(async (tx) => {
      const existingLog = await tx.rankedMatchLog.findUnique({
        where: { matchUuid: input.matchUuid }
      });
      if (existingLog) {
        return { applied: false, duplicate: true };
      }

      await tx.season.upsert({
        where: { id: ACTIVE_SEASON.id },
        create: {
          id: ACTIVE_SEASON.id,
          slug: ACTIVE_SEASON.slug,
          name: ACTIVE_SEASON.name,
          isActive: true
        },
        update: {}
      });

      const currentRows = await Promise.all(
        input.participants.map(async (p) => {
          const row = await tx.leaderboardEntry.findUnique({
            where: {
              seasonId_playerId: {
                seasonId: ACTIVE_SEASON.id,
                playerId: p.playerId
              }
            }
          });
          return {
            participant: p,
            rating: row?.rating ?? COMPETITIVE_CONSTANTS.DEFAULT_RATING
          };
        })
      );

      const deltas = computeRankedRatingDeltas(
        input.mode,
        currentRows.map((r) => ({
          playerId: r.participant.playerId,
          rating: r.rating,
          placement: r.participant.placement,
          team: r.participant.team,
          won: r.participant.won
        }))
      );

      const deltaMap = new Map(deltas.map((d) => [d.playerId, d]));

      for (const r of currentRows) {
        const p = r.participant;
        const delta = deltaMap.get(p.playerId);
        const newRating = delta ? delta.newRating : r.rating;

        await tx.leaderboardEntry.upsert({
          where: {
            seasonId_playerId: {
              seasonId: ACTIVE_SEASON.id,
              playerId: p.playerId
            }
          },
          create: {
            seasonId: ACTIVE_SEASON.id,
            playerId: p.playerId,
            rating: newRating,
            wins: p.won ? 1 : 0,
            kills: p.kills,
            matches: 1
          },
          update: {
            rating: newRating,
            wins: { increment: p.won ? 1 : 0 },
            kills: { increment: p.kills },
            matches: { increment: 1 }
          }
        });
      }

      await tx.rankedMatchLog.create({
        data: {
          matchUuid: input.matchUuid,
          seasonId: ACTIVE_SEASON.id
        }
      });

      return { applied: true, duplicate: false };
    });
  }

  /**
   * Returns paginated real persisted leaderboard entries ordered by rating DESC.
   * For "global", deduplicates across seasons by each player's highest recorded rating.
   */
  async getLeaderboard(
    query: LeaderboardQuery,
    seasonId: string = ACTIVE_SEASON.id
  ): Promise<LeaderboardResponseDto> {
    const db = await this.getClient();

    if (query.scope === "season") {
      const totalCount = await db.leaderboardEntry.count({
        where: { seasonId }
      });
      const skip = (query.page - 1) * query.limit;
      const rows = await db.leaderboardEntry.findMany({
        where: { seasonId },
        orderBy: [{ rating: "desc" }, { wins: "desc" }, { kills: "desc" }],
        skip,
        take: query.limit,
        include: {
          player: { select: { id: true, displayName: true, accountLevel: true } }
        }
      });

      const entries: LeaderboardEntryDto[] = rows.map((row, idx) => ({
        rank: skip + idx + 1,
        playerId: row.playerId,
        displayName: row.player.displayName,
        accountLevel: row.player.accountLevel,
        seasonId: row.seasonId,
        rating: row.rating,
        rankInfo: getRankInfo(row.rating),
        wins: row.wins,
        kills: row.kills,
        matches: row.matches
      }));

      return {
        scope: "season",
        seasonId,
        seasonName: ACTIVE_SEASON.name,
        page: query.page,
        limit: query.limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / query.limit)),
        entries
      };
    }

    // Global scope: aggregate across seasons per player (best rating, summed wins/kills/matches)
    const allRows = await db.leaderboardEntry.findMany({
      orderBy: [{ rating: "desc" }, { wins: "desc" }, { kills: "desc" }],
      include: {
        player: { select: { id: true, displayName: true, accountLevel: true } }
      }
    });

    const byPlayer = new Map<
      string,
      {
        playerId: string;
        displayName: string;
        accountLevel: number;
        seasonId: string;
        rating: number;
        wins: number;
        kills: number;
        matches: number;
      }
    >();

    for (const row of allRows) {
      const prev = byPlayer.get(row.playerId);
      if (!prev) {
        byPlayer.set(row.playerId, {
          playerId: row.playerId,
          displayName: row.player.displayName,
          accountLevel: row.player.accountLevel,
          seasonId: row.seasonId,
          rating: row.rating,
          wins: row.wins,
          kills: row.kills,
          matches: row.matches
        });
      } else {
        if (row.rating > prev.rating) {
          prev.rating = row.rating;
          prev.seasonId = row.seasonId;
        }
        prev.wins += row.wins;
        prev.kills += row.kills;
        prev.matches += row.matches;
      }
    }

    const sorted = Array.from(byPlayer.values()).sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.kills - a.kills;
    });

    const totalCount = sorted.length;
    const skip = (query.page - 1) * query.limit;
    const pageSlice = sorted.slice(skip, skip + query.limit);

    return {
      scope: "global",
      seasonId: "global",
      seasonName: "GLOBAL ALL-TIME",
      page: query.page,
      limit: query.limit,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / query.limit)),
      entries: pageSlice.map((row, idx) => ({
        rank: skip + idx + 1,
        playerId: row.playerId,
        displayName: row.displayName,
        accountLevel: row.accountLevel,
        seasonId: row.seasonId,
        rating: row.rating,
        rankInfo: getRankInfo(row.rating),
        wins: row.wins,
        kills: row.kills,
        matches: row.matches
      }))
    };
  }

  async sendFriendRequest(
    requesterId: string,
    rawTarget: unknown
  ): Promise<SocialOpResult<{ friendshipId: string; status: string }>> {
    const query = typeof rawTarget === "string" ? rawTarget.trim() : "";
    if (query.length < 2) {
      return { ok: false, status: 400, error: "Enter a valid player display name or ID." };
    }

    const db = await this.getClient();
    const publicId = normalizePlayerIdQuery(query);
    const normalizedName = normalizeDisplayName(query);
    const orClauses: Array<Record<string, unknown>> = [
      { id: query },
      { displayNameNormalized: normalizedName },
      { displayName: { equals: query, mode: "insensitive" } }
    ];
    if (publicId) {
      orClauses.unshift({ publicPlayerId: publicId });
    }
    const target = await db.player.findFirst({
      where: { OR: orClauses }
    });

    if (!target) {
      return { ok: false, status: 404, error: "Player not found." };
    }
    if (target.id === requesterId) {
      return { ok: false, status: 400, error: "You cannot add yourself as a friend." };
    }

    const existing = await db.friendship.findFirst({
      where: {
        OR: [
          { requesterId, addresseeId: target.id },
          { requesterId: target.id, addresseeId: requesterId }
        ]
      }
    });

    if (existing) {
      if (existing.status === "accepted") {
        return { ok: false, status: 409, error: "Already friends." };
      }
      if (existing.requesterId === target.id && existing.status === "pending") {
        const updated = await db.friendship.update({
          where: { id: existing.id },
          data: { status: "accepted" }
        });
        return { ok: true, data: { friendshipId: updated.id, status: updated.status } };
      }
      return { ok: false, status: 409, error: "Friend request already pending." };
    }

    const created = await db.friendship.create({
      data: {
        requesterId,
        addresseeId: target.id,
        status: "pending"
      }
    });
    return { ok: true, data: { friendshipId: created.id, status: created.status } };
  }

  async respondFriendRequest(
    playerId: string,
    friendshipId: string,
    action: "accept" | "decline"
  ): Promise<SocialOpResult<{ status: string }>> {
    const db = await this.getClient();
    const row = await db.friendship.findUnique({ where: { id: friendshipId } });
    if (!row || row.addresseeId !== playerId || row.status !== "pending") {
      return { ok: false, status: 404, error: "Pending friend request not found." };
    }
    if (action === "decline") {
      await db.friendship.delete({ where: { id: friendshipId } });
      return { ok: true, data: { status: "declined" } };
    }
    await db.friendship.update({
      where: { id: friendshipId },
      data: { status: "accepted" }
    });
    return { ok: true, data: { status: "accepted" } };
  }

  async removeFriend(playerId: string, targetPlayerId: string): Promise<boolean> {
    const db = await this.getClient();
    const res = await db.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: playerId, addresseeId: targetPlayerId },
          { requesterId: targetPlayerId, addresseeId: playerId }
        ]
      }
    });
    return res.count > 0;
  }

  async listFriends(
    playerId: string,
    getPresence: (id: string) => PresenceSnapshot
  ): Promise<FriendsPayloadDto> {
    const db = await this.getClient();
    const rows = await db.friendship.findMany({
      where: {
        OR: [{ requesterId: playerId }, { addresseeId: playerId }]
      },
      include: {
        requester: { select: { id: true, publicPlayerId: true, displayName: true, avatarUrl: true, accountLevel: true } },
        addressee: { select: { id: true, publicPlayerId: true, displayName: true, avatarUrl: true, accountLevel: true } }
      }
    });

    const friends: FriendEntryDto[] = [];
    const incoming: FriendEntryDto[] = [];
    const outgoing: FriendEntryDto[] = [];

    for (const row of rows) {
      const isRequester = row.requesterId === playerId;
      const other = isRequester ? row.addressee : row.requester;
      const otherMeta = other as {
        id: string;
        publicPlayerId?: string | null;
        displayName: string;
        avatarUrl?: string | null;
        accountLevel: number;
      };
      const dto: FriendEntryDto = {
        friendshipId: row.id,
        playerId: otherMeta.id,
        publicPlayerId: otherMeta.publicPlayerId ?? null,
        displayName: otherMeta.displayName,
        avatarUrl: otherMeta.avatarUrl ?? null,
        accountLevel: otherMeta.accountLevel,
        presence: getPresence(otherMeta.id)
      };

      if (row.status === "accepted") friends.push(dto);
      else if (row.status === "pending") {
        if (isRequester) outgoing.push(dto);
        else incoming.push(dto);
      }
    }

    friends.sort((a, b) => Number(b.presence.online) - Number(a.presence.online));
    return { friends, incoming, outgoing };
  }

  /**
   * Public-safe player search by username prefix/substring or friendly `ID-XXXXXX`.
   * Never returns email addresses or session metadata.
   */
  async searchPlayers(
    rawQuery: unknown,
    excludePlayerId: string,
    getPresence: (id: string) => PresenceSnapshot
  ): Promise<PlayerSearchResultDto[]> {
    const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
    if (query.length < 2) return [];
    const db = await this.getClient();
    const publicId = normalizePlayerIdQuery(query);
    const orClauses: Array<Record<string, unknown>> = [
      { displayName: { contains: query, mode: "insensitive" } },
      { id: query }
    ];
    if (publicId) {
      orClauses.unshift({ publicPlayerId: publicId });
    }
    const rows = await db.player.findMany({
      where: {
        AND: [{ id: { not: excludePlayerId } }, { OR: orClauses }]
      },
      take: 8,
      select: {
        id: true,
        publicPlayerId: true,
        displayName: true,
        avatarUrl: true,
        accountLevel: true
      }
    });
    return rows.map((r) => ({
      playerId: r.id,
      publicPlayerId: r.publicPlayerId ?? null,
      displayName: r.displayName,
      avatarUrl: r.avatarUrl ?? null,
      accountLevel: r.accountLevel,
      presence: getPresence(r.id)
    }));
  }

  async createParty(
    hostId: string,
    getPresence: (id: string) => PresenceSnapshot
  ): Promise<SocialOpResult<PartyDto>> {
    await this.leaveParty(hostId);
    const db = await this.getClient();

    let code = generateRoomCode(6);
    for (let attempt = 0; attempt < 5; attempt++) {
      const clash = await db.party.findUnique({ where: { code } });
      if (!clash) break;
      code = generateRoomCode(6);
    }

    const party = await db.party.create({
      data: {
        code,
        hostId,
        maxSize: COMPETITIVE_CONSTANTS.MAX_PARTY_SIZE,
        members: {
          create: { playerId: hostId }
        }
      }
    });

    const dto = await this.getPartyById(party.id, getPresence);
    if (!dto) return { ok: false, status: 500, error: "Failed to load created party." };
    return { ok: true, data: dto };
  }

  async joinPartyByCode(
    playerId: string,
    rawCode: unknown,
    getPresence: (id: string) => PresenceSnapshot
  ): Promise<SocialOpResult<PartyDto>> {
    const code = sanitizeInviteCode(rawCode);
    if (code.length < 4) {
      return { ok: false, status: 400, error: "Invalid party code." };
    }

    const db = await this.getClient();
    const party = await db.party.findUnique({
      where: { code },
      include: {
        members: {
          include: {
            player: { select: { id: true, displayName: true, accountLevel: true } }
          }
        }
      }
    });

    if (!party) {
      return { ok: false, status: 404, error: "Party not found." };
    }
    if (party.members.some((m) => m.playerId === playerId)) {
      const dto = this.mapParty(party, getPresence);
      return { ok: true, data: dto };
    }
    if (!canJoinParty(party.members.length)) {
      return { ok: false, status: 409, error: `Party is full (max ${party.maxSize}).` };
    }

    await this.leaveParty(playerId);
    await db.partyMember.create({
      data: { partyId: party.id, playerId }
    });

    const refreshed = await this.getPartyById(party.id, getPresence);
    if (!refreshed) return { ok: false, status: 500, error: "Failed to refresh party." };
    return { ok: true, data: refreshed };
  }

  async leaveParty(playerId: string): Promise<void> {
    const db = await this.getClient();
    const membership = await db.partyMember.findUnique({ where: { playerId } });
    if (!membership) return;

    await db.partyMember.delete({
      where: { partyId_playerId: { partyId: membership.partyId, playerId } }
    });

    const party = await db.party.findUnique({
      where: { id: membership.partyId },
      include: {
        members: {
          orderBy: { joinedAt: "asc" },
          include: {
            player: { select: { id: true, displayName: true, accountLevel: true } }
          }
        }
      }
    });
    if (!party) return;

    if (party.members.length === 0) {
      await db.party.delete({ where: { id: party.id } });
    } else if (party.hostId === playerId) {
      const nextHost = party.members[0]?.playerId;
      if (nextHost) {
        await db.party.update({
          where: { id: party.id },
          data: { hostId: nextHost }
        });
      }
    }
  }

  async getPlayerParty(
    playerId: string,
    getPresence: (id: string) => PresenceSnapshot
  ): Promise<PartyDto | null> {
    const db = await this.getClient();
    const membership = await db.partyMember.findUnique({ where: { playerId } });
    if (!membership) return null;
    return this.getPartyById(membership.partyId, getPresence);
  }

  private async getPartyById(
    partyId: string,
    getPresence: (id: string) => PresenceSnapshot
  ): Promise<PartyDto | null> {
    const db = await this.getClient();
    const party = await db.party.findUnique({
      where: { id: partyId },
      include: {
        members: {
          orderBy: { joinedAt: "asc" },
          include: {
            player: { select: { id: true, displayName: true, accountLevel: true } }
          }
        }
      }
    });
    if (!party) return null;
    return this.mapParty(party, getPresence);
  }

  private mapParty(
    party: {
      id: string;
      code: string;
      hostId: string;
      maxSize: number;
      members: Array<{
        playerId: string;
        player: { id: string; displayName: string; accountLevel: number };
      }>;
    },
    getPresence: (id: string) => PresenceSnapshot
  ): PartyDto {
    return {
      id: party.id,
      code: party.code,
      hostId: party.hostId,
      maxSize: party.maxSize,
      members: party.members.map((m) => ({
        playerId: m.player.id,
        displayName: m.player.displayName,
        accountLevel: m.player.accountLevel,
        isHost: m.player.id === party.hostId,
        presence: getPresence(m.player.id)
      }))
    };
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
      this.client = null;
    }
  }
}
