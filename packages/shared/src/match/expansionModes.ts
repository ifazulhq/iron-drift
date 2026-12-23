import type { GameMode, TeamId } from "../types/index.js";

export interface ModeRuleset {
  readonly id: GameMode;
  readonly displayName: string;
  readonly description: string;
  readonly durationSec: number;
  readonly overtimeSec: number;
  readonly respawnsAllowed: boolean;
  readonly teamBased: boolean;
  readonly scoreLimit: number;
  readonly pickupRespawnSec: number;
  readonly killScoreMultiplier: number;
  readonly boostRegenMultiplier: number;
}

export const MODE_RULESETS: Readonly<Record<GameMode, ModeRuleset>> = {
  ffa: {
    id: "ffa",
    displayName: "FREE FOR ALL",
    description: "6 players · 180s + 30s sudden-death OT · Highest score wins",
    durationSec: 180,
    overtimeSec: 30,
    respawnsAllowed: true,
    teamBased: false,
    scoreLimit: 0,
    pickupRespawnSec: 12,
    killScoreMultiplier: 1.0,
    boostRegenMultiplier: 1.0
  },
  tdm: {
    id: "tdm",
    displayName: "3V3 TEAM DEATHMATCH",
    description: "Alpha vs Bravo · Balanced squads · No friendly fire",
    durationSec: 180,
    overtimeSec: 30,
    respawnsAllowed: true,
    teamBased: true,
    scoreLimit: 0,
    pickupRespawnSec: 12,
    killScoreMultiplier: 1.0,
    boostRegenMultiplier: 1.0
  },
  core_control: {
    id: "core_control",
    displayName: "CORE CONTROL",
    description: "Capture the central energy core · +10 pts/sec uncontested · First to 300",
    durationSec: 180,
    overtimeSec: 30,
    respawnsAllowed: true,
    teamBased: true,
    scoreLimit: 300,
    pickupRespawnSec: 12,
    killScoreMultiplier: 1.0,
    boostRegenMultiplier: 1.0
  },
  last_car_standing: {
    id: "last_car_standing",
    displayName: "LAST CAR STANDING",
    description: "No respawns · Outlast every opponent to claim victory",
    durationSec: 150,
    overtimeSec: 20,
    respawnsAllowed: false,
    teamBased: false,
    scoreLimit: 0,
    pickupRespawnSec: 12,
    killScoreMultiplier: 1.5,
    boostRegenMultiplier: 1.0
  },
  chaos_rush: {
    id: "chaos_rush",
    displayName: "CHAOS RUSH",
    description: "2× score · Fast 6s pickups · +50% boost recharge",
    durationSec: 120,
    overtimeSec: 20,
    respawnsAllowed: true,
    teamBased: false,
    scoreLimit: 0,
    pickupRespawnSec: 6,
    killScoreMultiplier: 2.0,
    boostRegenMultiplier: 1.5
  }
} as const;

export const GAME_MODES: readonly GameMode[] = [
  "ffa",
  "tdm",
  "core_control",
  "last_car_standing",
  "chaos_rush"
];

export function getModeRuleset(mode: GameMode): ModeRuleset {
  return MODE_RULESETS[mode];
}

export interface CoreControlStatus {
  readonly ownerTeam: TeamId;
  readonly contested: boolean;
  readonly alphaScore: number;
  readonly bravoScore: number;
  readonly reachedLimit: boolean;
}

const CORE_RADIUS_SQ = 12 * 12;
const CORE_POINTS_PER_SEC = 10;

/**
 * Pure authoritative state tracker for the Core Control capture-the-zone mode.
 */
export class CoreControlTracker {
  private alphaScore = 0;
  private bravoScore = 0;
  private ownerTeam: TeamId = "none";
  private contested = false;

  reset(): void {
    this.alphaScore = 0;
    this.bravoScore = 0;
    this.ownerTeam = "none";
    this.contested = false;
  }

  step(
    dt: number,
    actors: ReadonlyArray<{ readonly x: number; readonly z: number; readonly alive: boolean; readonly team: TeamId }>
  ): CoreControlStatus {
    let alphaInside = 0;
    let bravoInside = 0;

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (!a || !a.alive) continue;
      if (a.x * a.x + a.z * a.z <= CORE_RADIUS_SQ) {
        if (a.team === "alpha") alphaInside++;
        else if (a.team === "bravo") bravoInside++;
      }
    }

    if (alphaInside > 0 && bravoInside > 0) {
      this.contested = true;
    } else if (alphaInside > 0) {
      this.contested = false;
      this.ownerTeam = "alpha";
      this.alphaScore += CORE_POINTS_PER_SEC * dt;
    } else if (bravoInside > 0) {
      this.contested = false;
      this.ownerTeam = "bravo";
      this.bravoScore += CORE_POINTS_PER_SEC * dt;
    } else {
      this.contested = false;
    }

    return this.getStatus();
  }

  getStatus(): CoreControlStatus {
    const limit = MODE_RULESETS.core_control.scoreLimit;
    return {
      ownerTeam: this.ownerTeam,
      contested: this.contested,
      alphaScore: Math.floor(this.alphaScore),
      bravoScore: Math.floor(this.bravoScore),
      reachedLimit: this.alphaScore >= limit || this.bravoScore >= limit
    };
  }
}
