import { ARENA_CONSTANTS, PHYSICS_CONSTANTS } from "../constants/index.js";
import { resolveStaticObstacle } from "../physics/collision.js";
import type { CollisionEvent, VehicleSimState } from "../physics/types.js";
import type { ArenaId } from "../types/index.js";
import { getArenaConfig } from "./arenas.js";
import {
  FOUNDRY_PIT_LAYOUT,
  getBiomeExtraObstacles,
  resolveOctagonArenaBounds,
  sampleFoundryElevation,
  type BoostPadDef,
  type SpawnPointDef
} from "./foundryPit.js";

export type FurnacePhase = "IDLE" | "WARNING" | "ACTIVE";

export interface FurnaceStatus {
  readonly phase: FurnacePhase;
  readonly cycleTime: number;
  readonly timeUntilActive: number;
  readonly timeRemainingInPhase: number;
  readonly intensity: number; // 0 (idle), 0..1 pulsing/ramp (warning), 1 (active)
}

const CYCLE_SEC = ARENA_CONSTANTS.FURNACE_CYCLE_SECONDS; // 45
const ACTIVE_SEC = ARENA_CONSTANTS.FURNACE_ACTIVE_SECONDS; // 10
const WARNING_SEC = ARENA_CONSTANTS.FURNACE_WARNING_SECONDS; // 4

export interface FurnaceConfig {
  readonly cycleSec?: number;
  readonly activeSec?: number;
  readonly warningSec?: number;
  readonly dps?: number;
}

export function getArenaHazardConfig(arenaId: ArenaId): Required<FurnaceConfig> {
  const cfg = getArenaConfig(arenaId);
  const warningSec = Math.min(ARENA_CONSTANTS.FURNACE_WARNING_SECONDS, Math.max(2, cfg.hazardCycleSec - cfg.hazardActiveSec - 4));
  return {
    cycleSec: cfg.hazardCycleSec,
    activeSec: cfg.hazardActiveSec,
    warningSec,
    dps: cfg.hazardDps
  };
}

/**
 * Deterministic central hazard state machine shared by client & server.
 * Defaults to Foundry Pit 45s cycle (31s IDLE -> 4s WARNING -> 10s ACTIVE, 30 DPS)
 * and accepts per-arena cycle/active/DPS overrides via `getArenaHazardConfig(arenaId)`.
 */
export class FurnaceStateMachine {
  private readonly cycleSec: number;
  private readonly activeSec: number;
  private readonly warningSec: number;
  private readonly warningStart: number;
  private readonly activeStart: number;
  private readonly dps: number;
  private cycleTime = 0;

  constructor(config?: FurnaceConfig) {
    this.cycleSec = config?.cycleSec && config.cycleSec > 0 ? config.cycleSec : CYCLE_SEC;
    this.activeSec =
      config?.activeSec && config.activeSec > 0 && config.activeSec < this.cycleSec
        ? config.activeSec
        : ACTIVE_SEC;
    this.warningSec =
      config?.warningSec && config.warningSec > 0 && config.warningSec < this.cycleSec - this.activeSec
        ? config.warningSec
        : WARNING_SEC;
    this.activeStart = this.cycleSec - this.activeSec;
    this.warningStart = Math.max(0, this.activeStart - this.warningSec);
    this.dps = config?.dps && config.dps > 0 ? config.dps : ARENA_CONSTANTS.FURNACE_DPS;
  }

  get currentTime(): number {
    return this.cycleTime;
  }

  get hazardDps(): number {
    return this.dps;
  }

  reset(): void {
    this.cycleTime = 0;
  }

  /**
   * Jumps immediately to the start of the warning window (useful for testing/demos).
   */
  triggerWarningNow(): void {
    this.cycleTime = this.warningStart;
  }

  update(dt: number): FurnaceStatus {
    if (dt > 0 && Number.isFinite(dt)) {
      this.cycleTime = (this.cycleTime + dt) % this.cycleSec;
    }
    return this.getStatus();
  }

  getStatus(): FurnaceStatus {
    const t = this.cycleTime;
    if (t >= this.activeStart) {
      return {
        phase: "ACTIVE",
        cycleTime: t,
        timeUntilActive: 0,
        timeRemainingInPhase: this.cycleSec - t,
        intensity: 1
      };
    }
    if (t >= this.warningStart) {
      const progress = (t - this.warningStart) / this.warningSec;
      return {
        phase: "WARNING",
        cycleTime: t,
        timeUntilActive: this.activeStart - t,
        timeRemainingInPhase: this.activeStart - t,
        intensity: 0.25 + 0.75 * progress
      };
    }
    return {
      phase: "IDLE",
      cycleTime: t,
      timeUntilActive: this.activeStart - t,
      timeRemainingInPhase: this.warningStart - t,
      intensity: 0
    };
  }

  isVehicleInsideHazard(state: VehicleSimState): boolean {
    if (state.y < FOUNDRY_PIT_LAYOUT.platformHeight - 1.0) {
      return false;
    }
    const r = FOUNDRY_PIT_LAYOUT.furnaceRadius;
    return state.x * state.x + state.z * state.z <= r * r;
  }

  computeDamage(state: VehicleSimState, dt: number): number {
    if (dt <= 0 || this.cycleTime < this.activeStart) {
      return 0;
    }
    if (!this.isVehicleInsideHazard(state)) {
      return 0;
    }
    return this.dps * dt;
  }
}

const BOOST_PAD_COOLDOWN_SEC = 1.5;

/**
 * Tracks per-vehicle boost pad activation cooldowns and applies boost reward + speed impulse.
 */
export class BoostPadTracker {
  private readonly lastTrigger = new Map<string, number>();

  clear(): void {
    this.lastTrigger.clear();
  }

  tryActivate(
    state: VehicleSimState,
    maxBoostSpeed: number,
    nowSec: number
  ): BoostPadDef | null {
    // Only ground-level vehicles trigger east/west boost strips
    if (state.y > 1.0) return null;

    const pads = FOUNDRY_PIT_LAYOUT.boostPads;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad) continue;
      if (
        Math.abs(state.x - pad.x) <= pad.halfWidth &&
        Math.abs(state.z - pad.z) <= pad.halfLength
      ) {
        const key = `${state.id}|${pad.id}`;
        const prev = this.lastTrigger.get(key);
        if (prev !== undefined && nowSec - prev < BOOST_PAD_COOLDOWN_SEC) {
          continue;
        }
        this.lastTrigger.set(key, nowSec);

        state.boost = Math.min(PHYSICS_CONSTANTS.BOOST_MAX, state.boost + pad.boostReward);

        // Apply forward surge along current vehicle travel/facing direction
        const sinY = Math.sin(state.yaw);
        const cosY = Math.cos(state.yaw);
        const fwdX = -sinY;
        const fwdZ = -cosY;
        const newVx = state.vx + fwdX * pad.speedImpulse;
        const newVz = state.vz + fwdZ * pad.speedImpulse;
        const newSpeed = Math.hypot(newVx, newVz);
        if (newSpeed > maxBoostSpeed && newSpeed > 1e-4) {
          const scale = maxBoostSpeed / newSpeed;
          state.vx = newVx * scale;
          state.vz = newVz * scale;
        } else {
          state.vx = newVx;
          state.vz = newVz;
        }
        state.speed = Math.hypot(state.vx, state.vz);
        return pad;
      }
    }

    return null;
  }
}

export interface Point2D {
  readonly x: number;
  readonly z: number;
}

/**
 * Selects the spawn point farthest from the nearest active enemy vehicle.
 * Used for respawn safety (Phase 5) and fair match openings.
 */
export function selectFarthestSafeSpawn(
  enemyPositions: readonly Point2D[],
  spawns: readonly SpawnPointDef[] = FOUNDRY_PIT_LAYOUT.spawnPoints
): SpawnPointDef {
  const first = spawns[0];
  if (!first) {
    throw new Error("Arena has no defined spawn points");
  }
  if (enemyPositions.length === 0) {
    return first;
  }

  let bestSpawn = first;
  let bestMinDistSq = -1;

  for (let i = 0; i < spawns.length; i++) {
    const sp = spawns[i];
    if (!sp) continue;

    let minDistSq = Number.POSITIVE_INFINITY;
    for (let j = 0; j < enemyPositions.length; j++) {
      const ep = enemyPositions[j];
      if (!ep) continue;
      const dx = sp.x - ep.x;
      const dz = sp.z - ep.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) minDistSq = dSq;
    }

    if (minDistSq > bestMinDistSq) {
      bestMinDistSq = minDistSq;
      bestSpawn = sp;
    }
  }

  return bestSpawn;
}

/**
 * Runs complete arena static collision + smooth elevation update:
 *  - Octagonal 140m x 140m perimeter wall containment
 *  - Four symmetric L-shaped pillar bunkers
 *  - Central platform retaining curbs (when vehicle is below deck edge)
 *  - ALL physical props & small obstacles (ramp guardrails, Jersey road barriers,
 *    55-gal oil drums, beacon posts, tripod floodlights, and biome boulders)
 *  - Smooth ground elevation across floor, ramps, and central deck
 */
export function resolveFoundryCollisions(
  state: VehicleSimState,
  radius: number,
  nowSec: number,
  dt: number,
  arenaId = "foundry_pit"
): CollisionEvent | null {
  let strongestEvent: CollisionEvent | null = null;
  const record = (evt: CollisionEvent | null): void => {
    if (!evt) return;
    if (!strongestEvent || evt.closingSpeed > strongestEvent.closingSpeed) {
      strongestEvent = evt;
    }
  };

  // Run static resolution pass twice for crisp corner/cluster stability
  // (e.g., squeezing between drums & bunkers or barriers & perimeter walls).
  const bunkers = FOUNDRY_PIT_LAYOUT.bunkerObstacles;
  const curbs = FOUNDRY_PIT_LAYOUT.platformRetainingWalls;
  const props = FOUNDRY_PIT_LAYOUT.propObstacles;
  const extras = getBiomeExtraObstacles(arenaId);

  for (let pass = 0; pass < 2; pass++) {
    // 1. Octagonal perimeter walls
    record(resolveOctagonArenaBounds(state, radius, nowSec));

    // 2. Four L-shaped pillar bunkers
    for (let i = 0; i < bunkers.length; i++) {
      const obs = bunkers[i];
      if (!obs) continue;
      record(resolveStaticObstacle(state, radius, obs, nowSec));
    }

    // 3. Central platform retaining curbs (solid if vehicle is still below deck height)
    if (state.y < FOUNDRY_PIT_LAYOUT.platformHeight - 0.55) {
      for (let i = 0; i < curbs.length; i++) {
        const obs = curbs[i];
        if (!obs) continue;
        record(resolveStaticObstacle(state, radius, obs, nowSec));
      }
    }

    // 4. Every placed arena prop, guardrail, post, floodlight, drum & Jersey barrier
    for (let i = 0; i < props.length; i++) {
      const obs = props[i];
      if (!obs) continue;
      record(resolveStaticObstacle(state, radius, obs, nowSec));
    }

    // 5. Biome-specific scanned boulders (Dust Devil & Frostbite)
    for (let i = 0; i < extras.length; i++) {
      const obs = extras[i];
      if (!obs) continue;
      record(resolveStaticObstacle(state, radius, obs, nowSec));
    }
  }

  // 6. Smooth vertical elevation across ground, 4 ramps, and 30m central platform
  const targetY = sampleFoundryElevation(state.x, state.z);
  const elevAlpha = 1 - Math.exp(-16 * Math.max(0.001, dt));
  state.y += (targetY - state.y) * elevAlpha;
  if (Math.abs(targetY - state.y) < 0.005) {
    state.y = targetY;
  }

  return strongestEvent;
}
