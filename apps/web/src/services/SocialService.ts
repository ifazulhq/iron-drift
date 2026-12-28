import {
  NETWORK_CONSTANTS,
  type LeaderboardScope,
  type MatchReplayData,
  type RankInfo,
  type ReplayHighlightClip
} from "@iron-drift/shared";

export interface ReplaySummaryDto {
  readonly matchUuid: string;
  readonly mode: string;
  readonly arenaId: string;
  readonly durationSec: number;
  readonly eventCount: number;
  readonly keyframeCount: number;
}

export interface ReplayDetailDto {
  readonly replay: MatchReplayData;
  readonly highlights: readonly ReplayHighlightClip[];
}

export interface PresenceInfo {
  readonly online: boolean;
  readonly activity: "menu" | "in_match" | "spectating" | "offline";
  readonly lastSeenMs: number;
}

export interface LeaderboardRowDto {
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

export interface LeaderboardDataDto {
  readonly scope: LeaderboardScope;
  readonly seasonId: string;
  readonly seasonName: string;
  readonly page: number;
  readonly limit: number;
  readonly totalCount: number;
  readonly totalPages: number;
  readonly entries: readonly LeaderboardRowDto[];
}

export interface ActiveRoomDto {
  readonly roomId: string;
  readonly mode: string;
  readonly arenaId?: string;
  readonly isPrivate: boolean;
  readonly isRanked: boolean;
  readonly phase: string;
  readonly playerCount: number;
  readonly maxPlayers: number;
  readonly spectatorCount: number;
  readonly locked: boolean;
}

export interface FriendItemDto {
  readonly friendshipId: string;
  readonly playerId: string;
  readonly publicPlayerId?: string | null;
  readonly displayName: string;
  readonly avatarUrl?: string | null;
  readonly accountLevel: number;
  readonly presence: PresenceInfo;
}

export interface PlayerSearchResultDto {
  readonly playerId: string;
  readonly publicPlayerId: string | null;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly accountLevel: number;
  readonly presence: PresenceInfo;
}

export interface FriendsDataDto {
  readonly friends: readonly FriendItemDto[];
  readonly incoming: readonly FriendItemDto[];
  readonly outgoing: readonly FriendItemDto[];
}

export interface PartyMemberItemDto {
  readonly playerId: string;
  readonly displayName: string;
  readonly accountLevel: number;
  readonly isHost: boolean;
  readonly presence: PresenceInfo;
}

export interface PartyDataDto {
  readonly id: string;
  readonly code: string;
  readonly hostId: string;
  readonly maxSize: number;
  readonly members: readonly PartyMemberItemDto[];
}

const DEFAULT_HTTP_URL = `http://localhost:${NETWORK_CONSTANTS.DEFAULT_SERVER_PORT}`;

/**
 * Client service for Phase 10 real server-backed leaderboards, active rooms,
 * friends + presence, and parties. Zero hardcoded/fake data.
 */
export class SocialService {
  private readonly httpUrl: string;

  constructor(httpUrl?: string) {
    this.httpUrl = httpUrl ?? import.meta.env.VITE_SERVER_HTTP_URL ?? DEFAULT_HTTP_URL;
  }

  async fetchLeaderboard(
    scope: LeaderboardScope,
    page = 1,
    limit = 15
  ): Promise<LeaderboardDataDto | null> {
    try {
      const res = await fetch(
        `${this.httpUrl}/api/leaderboard?scope=${encodeURIComponent(scope)}&page=${page}&limit=${limit}`,
        { method: "GET", credentials: "include" }
      );
      if (!res.ok) return null;
      return (await res.json()) as LeaderboardDataDto;
    } catch {
      return null;
    }
  }

  async fetchActiveRooms(): Promise<ActiveRoomDto[]> {
    try {
      const res = await fetch(`${this.httpUrl}/api/rooms`, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: ActiveRoomDto[] };
      return data.rooms ?? [];
    } catch {
      return [];
    }
  }

  async fetchFriends(): Promise<FriendsDataDto | null> {
    try {
      const res = await fetch(`${this.httpUrl}/api/friends`, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) return null;
      return (await res.json()) as FriendsDataDto;
    } catch {
      return null;
    }
  }

  async searchPlayers(query: string): Promise<PlayerSearchResultDto[]> {
    const q = query.trim();
    if (q.length < 2) return [];
    try {
      const res = await fetch(
        `${this.httpUrl}/api/players/search?q=${encodeURIComponent(q)}`,
        { method: "GET", credentials: "include" }
      );
      if (!res.ok) return [];
      const data = (await res.json()) as { results?: PlayerSearchResultDto[] };
      return data.results ?? [];
    } catch {
      return [];
    }
  }

  async sendFriendRequest(target: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.httpUrl}/api/friends/request`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target })
      });
      const data = (await res.json()) as { error?: string };
      return res.ok ? { ok: true } : { ok: false, error: data.error ?? "Request failed" };
    } catch {
      return { ok: false, error: "Server unavailable" };
    }
  }

  async respondFriendRequest(
    friendshipId: string,
    action: "accept" | "decline"
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`${this.httpUrl}/api/friends/respond`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId, action })
      });
      const data = (await res.json()) as { error?: string };
      return res.ok ? { ok: true } : { ok: false, error: data.error ?? "Action failed" };
    } catch {
      return { ok: false, error: "Server unavailable" };
    }
  }

  async removeFriend(targetPlayerId: string): Promise<boolean> {
    try {
      const res = await fetch(
        `${this.httpUrl}/api/friends/${encodeURIComponent(targetPlayerId)}`,
        { method: "DELETE", credentials: "include" }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  async fetchMyParty(): Promise<PartyDataDto | null> {
    try {
      const res = await fetch(`${this.httpUrl}/api/parties/me`, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { party?: PartyDataDto | null };
      return data.party ?? null;
    } catch {
      return null;
    }
  }

  async createParty(): Promise<{ ok: boolean; party?: PartyDataDto; error?: string }> {
    try {
      const res = await fetch(`${this.httpUrl}/api/parties`, {
        method: "POST",
        credentials: "include"
      });
      const data = (await res.json()) as { party?: PartyDataDto; error?: string };
      if (!res.ok || !data.party) {
        return { ok: false, error: data.error ?? "Failed to create party" };
      }
      return { ok: true, party: data.party };
    } catch {
      return { ok: false, error: "Server unavailable" };
    }
  }

  async joinParty(code: string): Promise<{ ok: boolean; party?: PartyDataDto; error?: string }> {
    try {
      const res = await fetch(`${this.httpUrl}/api/parties/join`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code })
      });
      const data = (await res.json()) as { party?: PartyDataDto; error?: string };
      if (!res.ok || !data.party) {
        return { ok: false, error: data.error ?? "Failed to join party" };
      }
      return { ok: true, party: data.party };
    } catch {
      return { ok: false, error: "Server unavailable" };
    }
  }

  async leaveParty(): Promise<boolean> {
    try {
      const res = await fetch(`${this.httpUrl}/api/parties/leave`, {
        method: "POST",
        credentials: "include"
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async fetchReplays(): Promise<ReplaySummaryDto[]> {
    try {
      const res = await fetch(`${this.httpUrl}/api/replays`, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { replays?: ReplaySummaryDto[] };
      return data.replays ?? [];
    } catch {
      return [];
    }
  }

  async fetchReplayDetail(matchUuid: string): Promise<ReplayDetailDto | null> {
    try {
      const res = await fetch(
        `${this.httpUrl}/api/replays/${encodeURIComponent(matchUuid)}`,
        { method: "GET", credentials: "include" }
      );
      if (!res.ok) return null;
      return (await res.json()) as ReplayDetailDto;
    } catch {
      return null;
    }
  }
}
