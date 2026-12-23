import type { VehicleId } from "../types/index.js";

export interface XpBreakdown {
  readonly base: number;
  readonly kills: number;
  readonly assists: number;
  readonly damage: number;
  readonly victory: number;
  readonly total: number;
}

export interface LevelProgress {
  readonly level: number;
  readonly totalXp: number;
  readonly xpIntoLevel: number;
  readonly xpForNextLevel: number;
  readonly progressPct: number;
}

export interface AchievementDef {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly metric: "kills" | "matches" | "wins" | "damageDealt" | "assists" | "accountLevel";
  readonly target: number;
  readonly xpReward: number;
  readonly rewardCosmeticId?: string;
}

export interface SeasonChallengeDef {
  readonly id: string;
  readonly title: string;
  readonly metric: "matches" | "kills" | "damageDealt";
  readonly target: number;
  readonly xpReward: number;
}

export interface CareerMetricsSnapshot {
  readonly matches: number;
  readonly wins: number;
  readonly kills: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly accountLevel: number;
}

export const ACTIVE_SEASON = {
  id: "season-0",
  slug: "foundry-ignition",
  name: "SEASON 0: FOUNDRY IGNITION"
} as const;

export const SEASON_CHALLENGES: readonly SeasonChallengeDef[] = [
  { id: "s0_play_3", title: "Complete 3 Arena Matches", metric: "matches", target: 3, xpReward: 200 },
  { id: "s0_kills_5", title: "Score 5 Eliminations", metric: "kills", target: 5, xpReward: 250 },
  { id: "s0_dmg_500", title: "Deal 500 Combat Damage", metric: "damageDealt", target: 500, xpReward: 220 }
];

export const ACHIEVEMENT_DEFS: readonly AchievementDef[] = [
  {
    id: "first_blood",
    title: "First Blood",
    description: "Score your first elimination in combat.",
    metric: "kills",
    target: 1,
    xpReward: 150,
    rewardCosmeticId: "paint:ember"
  },
  {
    id: "winner_circle",
    title: "Foundry Victor",
    description: "Win your first arena match.",
    metric: "wins",
    target: 1,
    xpReward: 200,
    rewardCosmeticId: "underglow:emerald"
  },
  {
    id: "team_player",
    title: "Wingman",
    description: "Earn 5 career assists.",
    metric: "assists",
    target: 5,
    xpReward: 150
  },
  {
    id: "veteran_driver",
    title: "Pit Veteran",
    description: "Complete 5 matches.",
    metric: "matches",
    target: 5,
    xpReward: 250,
    rewardCosmeticId: "wheels:forged_gold"
  },
  {
    id: "heavy_hitter",
    title: "Steel Crusher",
    description: "Deal 1,000 lifetime combat damage.",
    metric: "damageDealt",
    target: 1000,
    xpReward: 250
  },
  {
    id: "iron_wrecker",
    title: "Wrecking Crew",
    description: "Score 10 lifetime eliminations.",
    metric: "kills",
    target: 10,
    xpReward: 300,
    rewardCosmeticId: "paint:crimson"
  },
  {
    id: "champion",
    title: "Arena Champion",
    description: "Win 5 career matches.",
    metric: "wins",
    target: 5,
    xpReward: 500,
    rewardCosmeticId: "exhaust:solar"
  },
  {
    id: "ace_level_5",
    title: "Rising Ace",
    description: "Reach Account Level 5.",
    metric: "accountLevel",
    target: 5,
    xpReward: 400,
    rewardCosmeticId: "decal:hazard"
  }
];

export const MASTERY_REWARDS: Readonly<Record<VehicleId, Readonly<Record<number, string>>>> = {
  viper: { 2: "underglow:cyan", 4: "exhaust:ion" },
  bruiser: { 2: "decal:twin_stripe", 4: "paint:olive" },
  titan: { 2: "wheels:carbon", 4: "bodyKit:heavy" },
  raptor: { 2: "underglow:emerald", 4: "paint:plasma_core" },
  phantom: { 2: "paint:neon_magenta", 4: "exhaust:crimson" },
  havoc: { 2: "paint:dune_rust", 4: "bodyKit:heavy" },
  warden: { 2: "paint:arctic_steel", 4: "wheels:ion_cyan" }
};

export interface PlayerTitleDef {
  readonly id: string;
  readonly label: string;
  readonly requirement: string;
}

export interface LimitedTimeEventDef {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  readonly mode: "chaos_rush" | "last_car_standing" | "core_control";
  readonly arenaId: "neon_district" | "dust_devil" | "frostbite";
  readonly xpMultiplier: number;
}

export const PLAYER_TITLES: readonly PlayerTitleDef[] = [
  { id: "rookie", label: "FOUNDRY ROOKIE", requirement: "Default" },
  { id: "drifter", label: "IRON DRIFTER", requirement: "Reach Account Level 3" },
  { id: "destroyer", label: "WRECKING CREW", requirement: "Score 10 lifetime kills" },
  { id: "apex", label: "APEX CONTENDER", requirement: "Reach APEX rank tier" },
  { id: "survivor", label: "LAST ONE STANDING", requirement: "Win Last Car Standing" }
];

export const LIMITED_TIME_EVENTS: readonly LimitedTimeEventDef[] = [
  {
    id: "lte_neon_chaos",
    name: "NEON OVERCHARGE WEEKEND",
    tagline: "Chaos Rush in Neon District · 2× Score & Fast 6s Pickups",
    mode: "chaos_rush",
    arenaId: "neon_district",
    xpMultiplier: 1.5
  },
  {
    id: "lte_cryo_survival",
    name: "FROSTBITE SURVIVAL",
    tagline: "Last Car Standing on Cryo Black Ice · Zero Respawns",
    mode: "last_car_standing",
    arenaId: "frostbite",
    xpMultiplier: 1.25
  }
];

/**
 * Authoritative server-side XP formula for a completed match.
 */
export function computeMatchXp(
  kills: number,
  assists: number,
  damageDealt: number,
  won: boolean
): XpBreakdown {
  const safeKills = Math.max(0, Math.floor(Number.isFinite(kills) ? kills : 0));
  const safeAssists = Math.max(0, Math.floor(Number.isFinite(assists) ? assists : 0));
  const safeDmg = Math.max(0, Math.floor(Number.isFinite(damageDealt) ? damageDealt : 0));

  const base = 100;
  const killXp = safeKills * 40;
  const assistXp = safeAssists * 20;
  const damageXp = Math.min(80, Math.floor(safeDmg / 50));
  const victory = won ? 120 : 0;

  return {
    base,
    kills: killXp,
    assists: assistXp,
    damage: damageXp,
    victory,
    total: base + killXp + assistXp + damageXp + victory
  };
}

/**
 * Computes account level & progress bar from total accumulated XP.
 * Threshold: 500 + (level - 1) * 250 XP per level.
 */
export function computeLevelFromXp(rawXp: number): LevelProgress {
  const totalXp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let level = 1;
  let remaining = totalXp;

  while (true) {
    const req = 500 + (level - 1) * 250;
    if (remaining < req) {
      return {
        level,
        totalXp,
        xpIntoLevel: remaining,
        xpForNextLevel: req,
        progressPct: Math.min(100, Math.round((remaining / req) * 100))
      };
    }
    remaining -= req;
    level++;
  }
}

/**
 * Computes individual vehicle mastery level & progress from vehicle XP.
 * Threshold: 300 + (mastery - 1) * 200 XP per mastery level.
 */
export function computeMasteryFromXp(rawXp: number): LevelProgress {
  const totalXp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let level = 1;
  let remaining = totalXp;

  while (true) {
    const req = 300 + (level - 1) * 200;
    if (remaining < req) {
      return {
        level,
        totalXp,
        xpIntoLevel: remaining,
        xpForNextLevel: req,
        progressPct: Math.min(100, Math.round((remaining / req) * 100))
      };
    }
    remaining -= req;
    level++;
  }
}

export function getAchievementMetricValue(
  metrics: CareerMetricsSnapshot,
  metric: AchievementDef["metric"]
): number {
  return metrics[metric];
}

/**
 * Evaluates all achievements against updated career metrics and returns ONLY
 * newly unlocked achievements (never duplicates already-unlocked IDs).
 */
export function evaluateNewAchievements(
  metrics: CareerMetricsSnapshot,
  alreadyUnlockedIds: ReadonlySet<string>
): AchievementDef[] {
  const unlocked: AchievementDef[] = [];
  for (let i = 0; i < ACHIEVEMENT_DEFS.length; i++) {
    const def = ACHIEVEMENT_DEFS[i];
    if (!def || alreadyUnlockedIds.has(def.id)) continue;
    if (getAchievementMetricValue(metrics, def.metric) >= def.target) {
      unlocked.push(def);
    }
  }
  return unlocked;
}
