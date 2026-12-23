import { describe, expect, it } from "vitest";
import {
  COMPETITIVE_CONSTANTS,
  canJoinParty,
  clampRating,
  computeFfaRatingDeltas,
  computeTdmRatingDeltas,
  getRankInfo,
  isRankedEligible,
  sanitizeInviteCode,
  validateLeaderboardQuery
} from "../../packages/shared/src/index.js";

describe("Phase 10 — Competitive Rating, Rank Tiers, Party & Leaderboard Validation", () => {
  it("maps Elo ratings into Iron -> Apex tiers and divisions", () => {
    expect(getRankInfo(750).tier).toBe("IRON");
    expect(getRankInfo(1000).tier).toBe("BRONZE");
    expect(getRankInfo(1150).tier).toBe("SILVER");
    expect(getRankInfo(1350).tier).toBe("GOLD");
    expect(getRankInfo(1600).tier).toBe("PLATINUM");
    expect(getRankInfo(1850)).toEqual({
      rating: 1850,
      tier: "APEX",
      division: "",
      label: "APEX"
    });
  });

  it("clamps rating floor/ceiling and rejects non-finite numbers", () => {
    expect(clampRating(-50)).toBe(COMPETITIVE_CONSTANTS.MIN_RATING);
    expect(clampRating(9999)).toBe(COMPETITIVE_CONSTANTS.MAX_RATING);
    expect(clampRating(Number.NaN)).toBe(COMPETITIVE_CONSTANTS.DEFAULT_RATING);
  });

  it("computes balanced FFA Elo deltas and refuses solo matches", () => {
    expect(computeFfaRatingDeltas([{ playerId: "solo", rating: 1000, placement: 1 }])).toEqual([]);

    const deltas = computeFfaRatingDeltas([
      { playerId: "p1", rating: 1000, placement: 1 },
      { playerId: "p2", rating: 1000, placement: 2 },
      { playerId: "p3", rating: 1000, placement: 3 }
    ]);
    expect(deltas).toHaveLength(3);
    expect(deltas[0]!.delta).toBeGreaterThan(0);
    expect(deltas[1]!.delta).toBe(0);
    expect(deltas[2]!.delta).toBeLessThan(0);
    expect(deltas.reduce((s, d) => s + d.delta, 0)).toBe(0);
  });

  it("computes team-average TDM Elo deltas and requires both teams", () => {
    expect(
      computeTdmRatingDeltas([{ playerId: "a1", rating: 1000, team: "alpha", won: true }])
    ).toEqual([]);

    const deltas = computeTdmRatingDeltas([
      { playerId: "a1", rating: 1000, team: "alpha", won: true },
      { playerId: "a2", rating: 1000, team: "alpha", won: true },
      { playerId: "b1", rating: 1000, team: "bravo", won: false },
      { playerId: "b2", rating: 1000, team: "bravo", won: false }
    ]);
    expect(deltas).toHaveLength(4);
    expect(deltas[0]!.delta).toBe(16);
    expect(deltas[2]!.delta).toBe(-16);
  });

  it("enforces party size cap, ranked eligibility, invite code cleanup, and leaderboard pagination bounds", () => {
    expect(isRankedEligible(1)).toBe(true);
    expect(isRankedEligible(0)).toBe(false);

    expect(canJoinParty(0)).toBe(true);
    expect(canJoinParty(2)).toBe(true);
    expect(canJoinParty(3)).toBe(false);

    expect(sanitizeInviteCode("ab-12!cd")).toBe("AB12CD");

    expect(validateLeaderboardQuery("global", "2", "999")).toEqual({
      scope: "global",
      page: 2,
      limit: COMPETITIVE_CONSTANTS.MAX_LEADERBOARD_LIMIT
    });
    expect(validateLeaderboardQuery("invalid", "-3", "0")).toEqual({
      scope: "season",
      page: 1,
      limit: COMPETITIVE_CONSTANTS.DEFAULT_LEADERBOARD_LIMIT
    });
  });
});
