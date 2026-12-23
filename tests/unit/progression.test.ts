import { describe, expect, it } from "vitest";
import {
  ACHIEVEMENT_DEFS,
  ACTIVE_SEASON,
  MASTERY_REWARDS,
  SEASON_CHALLENGES,
  computeLevelFromXp,
  computeMasteryFromXp,
  computeMatchXp,
  evaluateNewAchievements
} from "../../packages/shared/src/index.js";

describe("Phase 9 — Progression, Levels, Mastery & Achievements", () => {
  it("computes accurate server-validated match XP and caps damage bonus", () => {
    const win = computeMatchXp(3, 2, 250, true);
    expect(win.base).toBe(100);
    expect(win.kills).toBe(120);
    expect(win.assists).toBe(40);
    expect(win.damage).toBe(5);
    expect(win.victory).toBe(120);
    expect(win.total).toBe(385);

    // Huge damage is capped at +80 XP; negative/NaN sanitized to 0
    const cap = computeMatchXp(-1, Number.NaN, 99999, false);
    expect(cap.kills).toBe(0);
    expect(cap.assists).toBe(0);
    expect(cap.damage).toBe(80);
    expect(cap.total).toBe(180);
  });

  it("advances account levels and vehicle mastery thresholds accurately", () => {
    expect(computeLevelFromXp(0).level).toBe(1);
    expect(computeLevelFromXp(499).level).toBe(1);
    const l2 = computeLevelFromXp(500);
    expect(l2.level).toBe(2);
    expect(l2.xpIntoLevel).toBe(0);
    expect(l2.xpForNextLevel).toBe(750);

    expect(computeLevelFromXp(1250).level).toBe(3);

    expect(computeMasteryFromXp(0).level).toBe(1);
    expect(computeMasteryFromXp(300).level).toBe(2);
    expect(computeMasteryFromXp(800).level).toBe(3);
  });

  it("evaluates achievement unlocks without ever duplicating already-unlocked awards", () => {
    const metrics = {
      matches: 5,
      wins: 1,
      kills: 2,
      assists: 5,
      damageDealt: 1200,
      accountLevel: 3
    };

    const firstPass = evaluateNewAchievements(metrics, new Set());
    const ids = firstPass.map((a) => a.id);
    expect(ids).toContain("first_blood");
    expect(ids).toContain("winner_circle");
    expect(ids).toContain("team_player");
    expect(ids).toContain("veteran_driver");
    expect(ids).toContain("heavy_hitter");
    expect(ids).not.toContain("iron_wrecker");
    expect(ids).not.toContain("champion");
    expect(ids).not.toContain("ace_level_5");

    // Re-evaluating with unlocked IDs recorded returns zero duplicates
    const secondPass = evaluateNewAchievements(metrics, new Set(ids));
    expect(secondPass).toEqual([]);
  });

  it("defines active season challenges, achievement catalog, and mastery milestone cosmetics", () => {
    expect(ACTIVE_SEASON.id).toBe("season-0");
    expect(SEASON_CHALLENGES.length).toBeGreaterThanOrEqual(3);
    expect(ACHIEVEMENT_DEFS.length).toBe(8);
    expect(MASTERY_REWARDS.viper[2]).toBeDefined();
    expect(MASTERY_REWARDS.bruiser[2]).toBeDefined();
    expect(MASTERY_REWARDS.titan[2]).toBeDefined();
  });
});
