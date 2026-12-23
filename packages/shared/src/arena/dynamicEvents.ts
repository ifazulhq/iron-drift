import type { ArenaId } from "../types/index.js";
import type { VehicleSimState } from "../physics/types.js";
import { getArenaConfig } from "./arenas.js";

export type DynamicEventType =
  | "none"
  | "furnace_overdrive"
  | "emp_blackout"
  | "sandstorm_gust"
  | "cryo_slick"
  | "boost_surge";

export interface MovingObstacleState {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
}

export interface HazardZoneState {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly dps: number;
}

export interface DynamicArenaSnapshot {
  readonly eventType: DynamicEventType;
  readonly label: string;
  readonly timeRemainingSec: number;
  readonly gripMultiplier: number;
  readonly speedMultiplier: number;
  readonly boostRegenBonus: number;
  readonly movingObstacles: readonly MovingObstacleState[];
  readonly hazardZones: readonly HazardZoneState[];
}

const EVENT_CYCLE_SEC = 35;
const EVENT_DURATION_SEC = 10;

const ARENA_EVENT_MAP: Readonly<Record<ArenaId, { type: DynamicEventType; label: string }>> = {
  foundry_pit: { type: "furnace_overdrive", label: "THERMAL SURGE" },
  neon_district: { type: "emp_blackout", label: "EMP GRID OVERLOAD" },
  dust_devil: { type: "sandstorm_gust", label: "SANDSTORM GUST" },
  frostbite: { type: "cryo_slick", label: "CRYO BLACK ICE" }
};

/**
 * Deterministic server-authoritative controller for Phase 11.5 Dynamic Arena Events:
 * moving barriers, rotating hazard zones, industrial events, and temporary modifiers.
 */
export class DynamicEventController {
  private elapsedSec = 0;
  readonly arenaId: ArenaId;

  constructor(arenaId: ArenaId = "foundry_pit") {
    this.arenaId = arenaId;
  }

  reset(): void {
    this.elapsedSec = 0;
  }

  step(dt: number): DynamicArenaSnapshot {
    if (dt > 0) this.elapsedSec += dt;
    return this.getSnapshot();
  }

  getSnapshot(): DynamicArenaSnapshot {
    const cfg = getArenaConfig(this.arenaId);
    const phase = this.elapsedSec % EVENT_CYCLE_SEC;
    const isActive = phase >= EVENT_CYCLE_SEC - EVENT_DURATION_SEC;

    // Alternating bonus surge every second cycle for variety
    const cycleIndex = Math.floor(this.elapsedSec / EVENT_CYCLE_SEC);
    const eventSpec =
      cycleIndex % 2 === 1
        ? { type: "boost_surge" as DynamicEventType, label: "NITRO OVERCHARGE" }
        : ARENA_EVENT_MAP[this.arenaId];

    const activeType: DynamicEventType = isActive ? eventSpec.type : "none";
    const timeRemainingSec = isActive ? EVENT_CYCLE_SEC - phase : EVENT_CYCLE_SEC - EVENT_DURATION_SEC - phase;

    // Two deterministic patrolling steel blast-shield barriers positioned cleanly
    // outside the north/south ramp mouths (|z|=27) and pickup pads (|z|=36)
    const osc = Math.sin(this.elapsedSec * 0.65);
    const movingObstacles: MovingObstacleState[] = [
      { id: "barrier-north", x: osc * 22, z: -30.5, halfWidth: 3.5, halfDepth: 1.4 },
      { id: "barrier-south", x: -osc * 22, z: 30.5, halfWidth: 3.5, halfDepth: 1.4 }
    ];

    // Rotating outer hazard zone when dynamic event is active
    const angle = this.elapsedSec * 0.45;
    const hazardZones: HazardZoneState[] = isActive && activeType !== "boost_surge"
      ? [
          {
            id: "zone-alpha",
            x: Math.cos(angle) * 28,
            z: Math.sin(angle) * 28,
            radius: 7.5,
            dps: cfg.hazardDps * 0.5
          }
        ]
      : [];

    let gripMultiplier = cfg.baseGripMultiplier;
    let speedMultiplier = 1.0;
    let boostRegenBonus = 0;

    if (activeType === "cryo_slick") gripMultiplier *= 0.72;
    else if (activeType === "sandstorm_gust") speedMultiplier = 0.88;
    else if (activeType === "emp_blackout") boostRegenBonus = -8;
    else if (activeType === "boost_surge") {
      speedMultiplier = 1.12;
      boostRegenBonus = 18;
    }

    return {
      eventType: activeType,
      label: isActive ? eventSpec.label : "STABLE",
      timeRemainingSec: Math.max(0, timeRemainingSec),
      gripMultiplier,
      speedMultiplier,
      boostRegenBonus,
      movingObstacles,
      hazardZones
    };
  }
}

/**
 * Resolves circle-vs-AABB collisions against deterministic patrolling arena barriers.
 */
export function resolveMovingObstacleCollisions(
  state: VehicleSimState,
  radius: number,
  obstacles: readonly MovingObstacleState[]
): boolean {
  let hit = false;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (!o) continue;
    const minX = o.x - o.halfWidth;
    const maxX = o.x + o.halfWidth;
    const minZ = o.z - o.halfDepth;
    const maxZ = o.z + o.halfDepth;

    const closestX = Math.max(minX, Math.min(state.x, maxX));
    const closestZ = Math.max(minZ, Math.min(state.z, maxZ));
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) continue;

    hit = true;
    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = radius - dist;
      state.x += nx * overlap;
      state.z += nz * overlap;
      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        state.vx -= 1.35 * vn * nx;
        state.vz -= 1.35 * vn * nz;
      }
    } else {
      state.z += radius;
    }
  }
  return hit;
}
