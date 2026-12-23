import { MATCH_CONSTANTS } from "../constants/index.js";
import type { GameMode, MatchPhase, TeamId } from "../types/index.js";
import { MODE_RULESETS } from "./expansionModes.js";

export interface MatchParticipantSummary {
  readonly sessionId: string;
  readonly displayName: string;
  readonly vehicleId: string;
  readonly team: TeamId;
  readonly score: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly alive: boolean;
  readonly hp: number;
}

export interface MatchResultsSummary {
  readonly mode: GameMode;
  readonly winnerId: string | null;
  readonly winnerName: string;
  readonly winnerTeam: TeamId;
  readonly teamAlphaScore: number;
  readonly teamBravoScore: number;
  readonly endedInOvertime: boolean;
  readonly durationSeconds: number;
  readonly standings: readonly MatchParticipantSummary[];
}

export interface KillFeedEntry {
  readonly id: number;
  readonly killerName: string | null;
  readonly victimName: string;
  readonly assistNames: readonly string[];
  readonly source: string;
  readonly createdAtMs: number;
}

export const KILL_FEED_MAX_VISIBLE = 3;
export const KILL_FEED_TTL_MS = 4000;

/**
 * Valid phase transition map preventing illegal state jumps.
 */
const ALLOWED_TRANSITIONS: Readonly<Record<MatchPhase, readonly MatchPhase[]>> = {
  WAITING: ["COUNTDOWN", "DISPOSED"],
  COUNTDOWN: ["WAITING", "ACTIVE", "DISPOSED"],
  ACTIVE: ["OVERTIME", "RESULTS", "DISPOSED"],
  OVERTIME: ["RESULTS", "DISPOSED"],
  RESULTS: ["WAITING", "DISPOSED"],
  DISPOSED: []
};

export function canTransitionMatchPhase(from: MatchPhase, to: MatchPhase): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Assigns a joining player to the team with fewer members (max 3 per team) for 3v3 TDM.
 */
export function assignBalancedTeam(
  mode: GameMode,
  existingTeams: readonly TeamId[]
): TeamId {
  if (mode !== "tdm" && mode !== "core_control") return "none";

  let alpha = 0;
  let bravo = 0;
  for (let i = 0; i < existingTeams.length; i++) {
    const t = existingTeams[i];
    if (t === "alpha") alpha++;
    else if (t === "bravo") bravo++;
  }
  return alpha <= bravo ? "alpha" : "bravo";
}

/**
 * Compares two participants for authoritative leaderboard ranking.
 * Tie-breaker order: score -> kills -> damageDealt -> fewer deaths -> alive/hp.
 */
export function compareParticipants(
  a: MatchParticipantSummary,
  b: MatchParticipantSummary
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.kills !== a.kills) return b.kills - a.kills;
  if (b.damageDealt !== a.damageDealt) return b.damageDealt - a.damageDealt;
  if (a.deaths !== b.deaths) return a.deaths - b.deaths;
  if (a.alive !== b.alive) return a.alive ? -1 : 1;
  return b.hp - a.hp;
}

export function computeTeamScores(participants: readonly MatchParticipantSummary[]): {
  alpha: number;
  bravo: number;
} {
  let alpha = 0;
  let bravo = 0;
  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    if (!p) continue;
    if (p.team === "alpha") alpha += p.score;
    else if (p.team === "bravo") bravo += p.score;
  }
  return { alpha, bravo };
}

/**
 * Returns true if the match is currently tied at the end of ACTIVE regulation
 * and therefore must enter 30-second sudden-death OVERTIME.
 */
export function isMatchTiedForOvertime(
  mode: GameMode,
  participants: readonly MatchParticipantSummary[]
): boolean {
  if (participants.length < 2) return false;

  if (mode === "tdm" || mode === "core_control") {
    const scores = computeTeamScores(participants);
    return scores.alpha === scores.bravo;
  }

  const sorted = [...participants].sort(compareParticipants);
  const first = sorted[0];
  const second = sorted[1];
  if (!first || !second) return false;
  return first.score === second.score;
}

/**
 * Resolves final ranked standings and winner for both FFA and 3v3 TDM.
 */
export function buildMatchResults(
  mode: GameMode,
  participants: readonly MatchParticipantSummary[],
  endedInOvertime: boolean,
  durationSeconds: number
): MatchResultsSummary {
  const standings = [...participants].sort(compareParticipants);
  const teamScores = computeTeamScores(participants);

  if (mode === "tdm" || mode === "core_control") {
    let winnerTeam: TeamId = "none";
    if (teamScores.alpha > teamScores.bravo) {
      winnerTeam = "alpha";
    } else if (teamScores.bravo > teamScores.alpha) {
      winnerTeam = "bravo";
    } else {
      // Sudden-death TDM tie-breakers: kills -> damage -> surviving total HP
      let alphaKills = 0;
      let bravoKills = 0;
      let alphaDmg = 0;
      let bravoDmg = 0;
      let alphaHp = 0;
      let bravoHp = 0;
      for (const p of participants) {
        if (p.team === "alpha") {
          alphaKills += p.kills;
          alphaDmg += p.damageDealt;
          if (p.alive) alphaHp += p.hp;
        } else if (p.team === "bravo") {
          bravoKills += p.kills;
          bravoDmg += p.damageDealt;
          if (p.alive) bravoHp += p.hp;
        }
      }
      if (alphaKills !== bravoKills) winnerTeam = alphaKills > bravoKills ? "alpha" : "bravo";
      else if (alphaDmg !== bravoDmg) winnerTeam = alphaDmg > bravoDmg ? "alpha" : "bravo";
      else if (alphaHp !== bravoHp) winnerTeam = alphaHp > bravoHp ? "alpha" : "bravo";
      else winnerTeam = "alpha";
    }

    const mvp = standings.find((p) => p.team === winnerTeam) ?? standings[0] ?? null;
    return {
      mode,
      winnerId: mvp?.sessionId ?? null,
      winnerName: winnerTeam === "alpha" ? "TEAM ALPHA" : "TEAM BRAVO",
      winnerTeam,
      teamAlphaScore: teamScores.alpha,
      teamBravoScore: teamScores.bravo,
      endedInOvertime,
      durationSeconds,
      standings
    };
  }

  const winner = standings[0] ?? null;
  return {
    mode,
    winnerId: winner?.sessionId ?? null,
    winnerName: winner?.displayName ?? "NO WINNER",
    winnerTeam: "none",
    teamAlphaScore: 0,
    teamBravoScore: 0,
    endedInOvertime,
    durationSeconds,
    standings
  };
}

/**
 * Pure server-side match state machine governing:
 *  WAITING -> COUNTDOWN (5s) -> ACTIVE (180s) -> OVERTIME (30s, no respawns) -> RESULTS -> DISPOSED
 */
export class MatchLifecycleController {
  private _phase: MatchPhase = "WAITING";
  private _timeRemaining = 0;
  private _elapsedActiveSec = 0;
  private _endedInOvertime = false;
  readonly mode: GameMode;

  constructor(mode: GameMode = "ffa") {
    this.mode = mode;
  }

  get phase(): MatchPhase {
    return this._phase;
  }

  get timeRemaining(): number {
    return this._timeRemaining;
  }

  get elapsedActiveSeconds(): number {
    return this._elapsedActiveSec;
  }

  get endedInOvertime(): boolean {
    return this._endedInOvertime;
  }

  get respawnsAllowed(): boolean {
    return this._phase === "ACTIVE" && MODE_RULESETS[this.mode].respawnsAllowed;
  }

  get combatEnabled(): boolean {
    return this._phase === "ACTIVE" || this._phase === "OVERTIME";
  }

  get movementEnabled(): boolean {
    return this._phase === "ACTIVE" || this._phase === "OVERTIME";
  }

  transitionTo(next: MatchPhase): boolean {
    if (!canTransitionMatchPhase(this._phase, next)) {
      return false;
    }
    this._phase = next;

    if (next === "COUNTDOWN") {
      this._timeRemaining = MATCH_CONSTANTS.COUNTDOWN_SECONDS;
    } else if (next === "ACTIVE") {
      this._timeRemaining = MODE_RULESETS[this.mode].durationSec;
      this._elapsedActiveSec = 0;
      this._endedInOvertime = false;
    } else if (next === "OVERTIME") {
      this._timeRemaining = MODE_RULESETS[this.mode].overtimeSec;
      this._endedInOvertime = true;
    } else if (next === "RESULTS" || next === "WAITING" || next === "DISPOSED") {
      this._timeRemaining = 0;
    }
    return true;
  }

  /**
   * Advances the match clock by `dt` seconds.
   * Returns a phase change event when a transition occurs.
   */
  step(
    dt: number,
    participants: readonly MatchParticipantSummary[]
  ): { transitioned: boolean; from: MatchPhase; to: MatchPhase; results?: MatchResultsSummary } {
    if (dt <= 0) {
      return { transitioned: false, from: this._phase, to: this._phase };
    }

    const from = this._phase;

    if (this._phase === "COUNTDOWN") {
      this._timeRemaining = Math.max(0, this._timeRemaining - dt);
      if (this._timeRemaining === 0) {
        this.transitionTo("ACTIVE");
        return { transitioned: true, from, to: "ACTIVE" };
      }
      return { transitioned: false, from, to: this._phase };
    }

    if (this._phase === "ACTIVE") {
      this._elapsedActiveSec += dt;
      this._timeRemaining = Math.max(0, this._timeRemaining - dt);
      const aliveCount = participants.filter((p) => p.alive).length;
      if (this.mode === "last_car_standing" && participants.length >= 2 && aliveCount <= 1) {
        this.transitionTo("RESULTS");
        return {
          transitioned: true,
          from,
          to: "RESULTS",
          results: buildMatchResults(this.mode, participants, false, this._elapsedActiveSec)
        };
      }
      if (this._timeRemaining === 0) {
        if (isMatchTiedForOvertime(this.mode, participants)) {
          this.transitionTo("OVERTIME");
          return { transitioned: true, from, to: "OVERTIME" };
        }
        this.transitionTo("RESULTS");
        return {
          transitioned: true,
          from,
          to: "RESULTS",
          results: buildMatchResults(this.mode, participants, false, this._elapsedActiveSec)
        };
      }
      return { transitioned: false, from, to: this._phase };
    }

    if (this._phase === "OVERTIME") {
      this._elapsedActiveSec += dt;
      this._timeRemaining = Math.max(0, this._timeRemaining - dt);

      const tieBroken = !isMatchTiedForOvertime(this.mode, participants);
      const aliveCount = participants.filter((p) => p.alive).length;
      const isTeamMode = this.mode === "tdm" || this.mode === "core_control";
      const shouldEndEarly =
        tieBroken ||
        (!isTeamMode && aliveCount <= 1) ||
        (isTeamMode &&
          (participants.filter((p) => p.team === "alpha" && p.alive).length === 0 ||
            participants.filter((p) => p.team === "bravo" && p.alive).length === 0));

      if (this._timeRemaining === 0 || shouldEndEarly) {
        this.transitionTo("RESULTS");
        return {
          transitioned: true,
          from,
          to: "RESULTS",
          results: buildMatchResults(this.mode, participants, true, this._elapsedActiveSec)
        };
      }
      return { transitioned: false, from, to: this._phase };
    }

    return { transitioned: false, from, to: this._phase };
  }
}

/**
 * Generates an unambiguous 6-character uppercase room code for private matches.
 */
export function generateRoomCode(length = 6): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)] ?? "A";
  }
  return code;
}

/**
 * Pure helper managing the kill feed cap (max 3 visible entries, 4s TTL).
 */
export function pruneKillFeed(
  entries: readonly KillFeedEntry[],
  nowMs: number
): KillFeedEntry[] {
  const alive = entries.filter((e) => nowMs - e.createdAtMs < KILL_FEED_TTL_MS);
  if (alive.length <= KILL_FEED_MAX_VISIBLE) return alive;
  return alive.slice(alive.length - KILL_FEED_MAX_VISIBLE);
}
