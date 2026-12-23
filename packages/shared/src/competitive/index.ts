import type { GameMode, TeamId } from "../types/index.js";

export type RankTier = "IRON" | "BRONZE" | "SILVER" | "GOLD" | "PLATINUM" | "APEX";
export type RankDivision = "III" | "II" | "I" | "";
export type LeaderboardScope = "global" | "season";
export type FriendshipStatus = "pending" | "accepted" | "blocked";

export interface RankInfo {
  readonly rating: number;
  readonly tier: RankTier;
  readonly division: RankDivision;
  readonly label: string;
}

export interface RankedFfaEntry {
  readonly playerId: string;
  readonly rating: number;
  readonly placement: number; // 1-based placement
}

export interface RankedTdmEntry {
  readonly playerId: string;
  readonly rating: number;
  readonly team: TeamId;
  readonly won: boolean;
}

export interface RatingDeltaResult {
  readonly playerId: string;
  readonly oldRating: number;
  readonly newRating: number;
  readonly delta: number;
}

export interface LeaderboardQuery {
  readonly scope: LeaderboardScope;
  readonly page: number;
  readonly limit: number;
}

export const COMPETITIVE_CONSTANTS = {
  DEFAULT_RATING: 1000,
  MIN_RATING: 100,
  MAX_RATING: 4000,
  K_FACTOR: 32,
  RANKED_MIN_LEVEL: 1,
  RANKED_MIN_PLAYERS: 2,
  MAX_PARTY_SIZE: 3,
  MAX_SPECTATORS_PER_ROOM: 4,
  DEFAULT_LEADERBOARD_LIMIT: 25,
  MAX_LEADERBOARD_LIMIT: 50
} as const;

const TIER_THRESHOLDS: ReadonlyArray<{
  readonly tier: RankTier;
  readonly min: number;
  readonly max: number;
}> = [
  { tier: "IRON", min: 0, max: 899 },
  { tier: "BRONZE", min: 900, max: 1099 },
  { tier: "SILVER", min: 1100, max: 1299 },
  { tier: "GOLD", min: 1300, max: 1499 },
  { tier: "PLATINUM", min: 1500, max: 1699 },
  { tier: "APEX", min: 1700, max: Number.POSITIVE_INFINITY }
];

export function clampRating(rating: number): number {
  if (!Number.isFinite(rating)) return COMPETITIVE_CONSTANTS.DEFAULT_RATING;
  return Math.max(
    COMPETITIVE_CONSTANTS.MIN_RATING,
    Math.min(COMPETITIVE_CONSTANTS.MAX_RATING, Math.round(rating))
  );
}

/**
 * Computes competitive rank tier and division from numeric MMR/Elo rating.
 */
export function getRankInfo(rawRating: number): RankInfo {
  const rating = clampRating(rawRating);
  const band = TIER_THRESHOLDS.find((t) => rating >= t.min && rating <= t.max) ?? TIER_THRESHOLDS[0];
  if (!band || band.tier === "APEX") {
    return { rating, tier: "APEX", division: "", label: "APEX" };
  }
  const span = band.max - band.min + 1;
  const offset = Math.max(0, rating - band.min);
  const bucket = Math.floor((offset / span) * 3);
  const division: RankDivision = bucket >= 2 ? "I" : bucket === 1 ? "II" : "III";
  return {
    rating,
    tier: band.tier,
    division,
    label: `${band.tier} ${division}`
  };
}

/**
 * Standard Elo expected score probability for player A against player B.
 */
export function computeExpectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

/**
 * Computes server-authoritative pairwise Elo rating deltas for ranked Free For All matches.
 * Requires at least 2 participants; returns empty list otherwise to protect rating integrity.
 */
export function computeFfaRatingDeltas(
  entries: readonly RankedFfaEntry[],
  kFactor: number = COMPETITIVE_CONSTANTS.K_FACTOR
): RatingDeltaResult[] {
  const n = entries.length;
  if (n < COMPETITIVE_CONSTANTS.RANKED_MIN_PLAYERS) {
    return [];
  }

  const results: RatingDeltaResult[] = [];
  for (let i = 0; i < n; i++) {
    const a = entries[i];
    if (!a) continue;
    const oldRating = clampRating(a.rating);
    let scoreSum = 0;
    let expectedSum = 0;

    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const b = entries[j];
      if (!b) continue;
      expectedSum += computeExpectedScore(oldRating, clampRating(b.rating));
      if (a.placement < b.placement) scoreSum += 1;
      else if (a.placement === b.placement) scoreSum += 0.5;
    }

    const avgActual = scoreSum / (n - 1);
    const avgExpected = expectedSum / (n - 1);
    const rawDelta = Math.round(kFactor * (avgActual - avgExpected));
    const newRating = clampRating(oldRating + rawDelta);
    results.push({
      playerId: a.playerId,
      oldRating,
      newRating,
      delta: newRating - oldRating
    });
  }

  return results;
}

/**
 * Computes server-authoritative team-average Elo deltas for ranked 3v3 TDM matches.
 * Requires at least one player on both alpha and bravo teams.
 */
export function computeTdmRatingDeltas(
  entries: readonly RankedTdmEntry[],
  kFactor: number = COMPETITIVE_CONSTANTS.K_FACTOR
): RatingDeltaResult[] {
  const alpha = entries.filter((e) => e.team === "alpha");
  const bravo = entries.filter((e) => e.team === "bravo");
  if (alpha.length === 0 || bravo.length === 0) {
    return [];
  }

  const avgAlpha =
    alpha.reduce((sum, e) => sum + clampRating(e.rating), 0) / alpha.length;
  const avgBravo =
    bravo.reduce((sum, e) => sum + clampRating(e.rating), 0) / bravo.length;

  const expectedAlpha = computeExpectedScore(avgAlpha, avgBravo);
  const expectedBravo = 1 - expectedAlpha;

  return entries
    .filter((e) => e.team === "alpha" || e.team === "bravo")
    .map((e) => {
      const oldRating = clampRating(e.rating);
      const expected = e.team === "alpha" ? expectedAlpha : expectedBravo;
      const actual = e.won ? 1 : 0;
      const rawDelta = Math.round(kFactor * (actual - expected));
      const newRating = clampRating(oldRating + rawDelta);
      return {
        playerId: e.playerId,
        oldRating,
        newRating,
        delta: newRating - oldRating
      };
    });
}

export function computeRankedRatingDeltas(
  mode: GameMode,
  entries: ReadonlyArray<{
    readonly playerId: string;
    readonly rating: number;
    readonly placement: number;
    readonly team: TeamId;
    readonly won: boolean;
  }>
): RatingDeltaResult[] {
  if (mode === "tdm") {
    return computeTdmRatingDeltas(entries);
  }
  return computeFfaRatingDeltas(entries);
}

export function isRankedEligible(accountLevel: number): boolean {
  return Number.isFinite(accountLevel) && accountLevel >= COMPETITIVE_CONSTANTS.RANKED_MIN_LEVEL;
}

export function canJoinParty(currentMemberCount: number): boolean {
  return (
    Number.isInteger(currentMemberCount) &&
    currentMemberCount >= 0 &&
    currentMemberCount < COMPETITIVE_CONSTANTS.MAX_PARTY_SIZE
  );
}

export function sanitizeInviteCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function validateLeaderboardQuery(
  rawScope: unknown,
  rawPage: unknown,
  rawLimit: unknown
): LeaderboardQuery {
  const scope: LeaderboardScope = rawScope === "global" ? "global" : "season";
  const parsedPage = typeof rawPage === "string" ? Number.parseInt(rawPage, 10) : Number(rawPage);
  const parsedLimit = typeof rawLimit === "string" ? Number.parseInt(rawLimit, 10) : Number(rawLimit);
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
  const limit = Number.isInteger(parsedLimit) && parsedLimit >= 1
    ? Math.min(COMPETITIVE_CONSTANTS.MAX_LEADERBOARD_LIMIT, parsedLimit)
    : COMPETITIVE_CONSTANTS.DEFAULT_LEADERBOARD_LIMIT;
  return { scope, page, limit };
}
