import type { GameMode, TeamId } from "@iron-drift/shared";

export interface PlayerRecord {
  readonly id: string;
  readonly publicPlayerId?: string | null;
  readonly displayName: string;
  readonly avatarUrl?: string | null;
  readonly needsUsernameSetup?: boolean;
  readonly isGuest: boolean;
  readonly accountLevel: number;
  readonly xp: number;
  readonly createdAt: Date;
}

export interface PlayerSessionRecord {
  readonly id: string;
  readonly playerId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
}

export interface PlayerStatsRecord {
  readonly playerId: string;
  readonly totalMatches: number;
  readonly wins: number;
  readonly losses: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly totalScore: number;
}

export interface RecentMatchDto {
  readonly matchUuid: string;
  readonly mode: string;
  readonly arena: string;
  readonly vehicleId: string;
  readonly team: string;
  readonly score: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly placement: number;
  readonly won: boolean;
  readonly completedAt: string;
}

export interface PlayerProfileDto {
  readonly id: string;
  readonly publicPlayerId?: string | null;
  readonly displayName: string;
  readonly avatarUrl?: string | null;
  readonly needsUsernameSetup?: boolean;
  readonly isGuest: boolean;
  readonly accountLevel: number;
  readonly xp: number;
  readonly stats: {
    readonly totalMatches: number;
    readonly wins: number;
    readonly losses: number;
    readonly kills: number;
    readonly deaths: number;
    readonly assists: number;
    readonly damageDealt: number;
    readonly totalScore: number;
    readonly winRate: number; // 0..100 integer percentage
  };
  readonly recentMatches: readonly RecentMatchDto[];
}

export interface MatchParticipantWriteInput {
  readonly playerId: string;
  readonly vehicleId: string;
  readonly team: TeamId;
  readonly score: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly placement: number;
  readonly won: boolean;
}

export interface MatchResultWriteInput {
  readonly matchUuid: string;
  readonly mode: GameMode;
  readonly arena: string;
  readonly winnerId: string | null;
  readonly winnerTeam: TeamId;
  readonly teamAlphaScore: number;
  readonly teamBravoScore: number;
  readonly endedInOvertime: boolean;
  readonly durationSeconds: number;
  readonly startedAt: Date;
  readonly completedAt: Date;
  readonly isRanked?: boolean;
  readonly participants: readonly MatchParticipantWriteInput[];
}

export interface PersistMatchOutcome {
  readonly persisted: boolean;
  readonly duplicate: boolean;
  readonly matchId?: string;
}

export function computeWinRate(wins: number, totalMatches: number): number {
  if (totalMatches <= 0) return 0;
  return Math.round((wins / totalMatches) * 100);
}

export interface PersistenceStore {
  createGuestPlayer(displayName: string): Promise<PlayerRecord>;
  findPlayerByGoogleSub?(googleSub: string): Promise<PlayerRecord | null>;
  createGooglePlayer?(input: {
    googleSub: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
  }): Promise<PlayerRecord>;
  linkGoogleAccount?(
    playerId: string,
    input: { googleSub: string; email: string; avatarUrl: string | null }
  ): Promise<PlayerRecord | null>;
  isDisplayNameTaken?(displayName: string, excludePlayerId?: string): Promise<boolean>;
  completeUsernameSetup?(playerId: string, displayName: string): Promise<PlayerRecord | null>;
  createSession(playerId: string, tokenHash: string, expiresAt: Date): Promise<PlayerSessionRecord>;
  getSessionByTokenHash(tokenHash: string): Promise<PlayerSessionRecord | null>;
  touchSession(sessionId: string, now: Date): Promise<void>;
  revokeSession(tokenHash: string, now: Date): Promise<boolean>;
  updateDisplayName(playerId: string, displayName: string): Promise<PlayerRecord | null>;
  getPlayerProfile(playerId: string, recentLimit?: number): Promise<PlayerProfileDto | null>;
  persistCompletedMatch(input: MatchResultWriteInput): Promise<PersistMatchOutcome>;
}
