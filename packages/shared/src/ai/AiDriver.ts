import { FOUNDRY_PIT_LAYOUT, getBiomeExtraObstacles } from "../arena/foundryPit.js";
import type { VehicleCombatState } from "../combat/types.js";
import type { ObstacleBox, VehicleInput, VehicleSimState } from "../physics/types.js";
import type { ArenaId, GameMode, TeamId } from "../types/index.js";
import type { PickupState } from "../weapons/pickups.js";
import type { VehicleDefinition } from "../vehicles/index.js";

export type AiDifficulty = "easy" | "normal" | "hard";

export interface AiActorSnapshot {
  readonly id: string;
  readonly team: TeamId;
  readonly physics: VehicleSimState;
  readonly combat: VehicleCombatState;
  readonly config: VehicleDefinition;
  readonly collisionRadius: number;
}

export interface AiDriveContext {
  readonly actor: AiActorSnapshot;
  readonly allActors: readonly AiActorSnapshot[];
  readonly pickups: readonly PickupState[];
  readonly furnaceActive: boolean;
  readonly furnaceWarning: boolean;
  readonly mode: GameMode;
  readonly arenaId: ArenaId;
  readonly simTime: number;
  readonly difficulty?: AiDifficulty;
}

export interface AiDecision {
  readonly input: VehicleInput;
  readonly firePrimary: boolean;
  readonly fireSpecial: boolean;
  readonly useAbility: boolean;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function isEnemy(self: AiActorSnapshot, other: AiActorSnapshot, mode: GameMode): boolean {
  if (other.id === self.id || !other.combat.alive) return false;
  if (mode === "tdm" || mode === "core_control") {
    return self.team === "none" || other.team !== self.team;
  }
  return true;
}

function addBoxRepulsion(
  x: number,
  z: number,
  y: number,
  box: ObstacleBox,
  margin: number,
  weight: number,
  out: { x: number; z: number }
): void {
  if (y > box.maxY + 0.5 || y < box.minY - 0.5) return;
  const cx = clamp(x, box.minX, box.maxX);
  const cz = clamp(z, box.minZ, box.maxZ);
  let dx = x - cx;
  let dz = z - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq >= margin * margin) return;

  if (distSq < 1e-4) {
    // Inside AABB: push toward nearest box face center
    const centerX = (box.minX + box.maxX) * 0.5;
    const centerZ = (box.minZ + box.maxZ) * 0.5;
    dx = x - centerX;
    dz = z - centerZ;
  }
  const dist = Math.max(0.25, Math.hypot(dx, dz));
  const strength = (1 - dist / margin) * weight;
  out.x += (dx / dist) * strength;
  out.z += (dz / dist) * strength;
}

function pickNearestRampEntry(x: number, z: number): { x: number; z: number } {
  const ramps = FOUNDRY_PIT_LAYOUT.ramps;
  let bestX = 0;
  let bestZ = 29;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    if (!r) continue;
    const rx = (r.minX + r.maxX) * 0.5;
    const rz = (r.minZ + r.maxZ) * 0.5;
    const dx = rx - x;
    const dz = rz - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = rx;
      bestZ = rz;
    }
  }
  return { x: bestX, z: bestZ };
}

/**
 * Pure deterministic AI driver shared by both offline VS AI combat and optional
 * server-side bot slots. Computes bounded steering, throttle/brake, drift, boost,
 * wall/bunker/hazard avoidance, pickup seeking, weapon firing, and abilities.
 */
export function computeAiInput(ctx: AiDriveContext): AiDecision {
  const { actor, allActors, pickups, furnaceActive, furnaceWarning, mode, arenaId, simTime } = ctx;
  const difficulty: AiDifficulty = ctx.difficulty ?? "normal";
  const phys = actor.physics;
  const combat = actor.combat;

  if (!combat.alive) {
    return {
      input: { throttle: 0, brake: 0, steer: 0, drift: false, boost: false },
      firePrimary: false,
      fireSpecial: false,
      useAbility: false
    };
  }

  const seed = hashString(actor.id);
  const orbitSign = seed % 2 === 0 ? 1 : -1;
  const aggroBias = difficulty === "hard" ? 1.0 : difficulty === "easy" ? 0.65 : 0.85;
  const aimConeRad = difficulty === "hard" ? 0.42 : difficulty === "easy" ? 0.25 : 0.34;
  const hpRatio = combat.maxHp > 0 ? combat.hp / combat.maxHp : 1;

  // 1. Find nearest living enemy
  let targetEnemy: AiActorSnapshot | null = null;
  let targetDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < allActors.length; i++) {
    const other = allActors[i];
    if (!other || !isEnemy(actor, other, mode)) continue;
    const d = Math.hypot(other.physics.x - phys.x, other.physics.z - phys.z);
    if (d < targetDist) {
      targetDist = d;
      targetEnemy = other;
    }
  }

  // 2. Check hazard urgency (evacuate central furnace before/during eruption)
  const distFromCenter = Math.hypot(phys.x, phys.z);
  const furnaceDangerRadius = FOUNDRY_PIT_LAYOUT.furnaceRadius + 9.5;
  const mustFleeFurnace =
    (furnaceActive || furnaceWarning) &&
    distFromCenter < furnaceDangerRadius &&
    phys.y > FOUNDRY_PIT_LAYOUT.platformHeight - 1.2;

  // 3. Choose goal point
  let goalX = 0;
  let goalZ = 34;
  let wantsPickup = false;

  if (mustFleeFurnace) {
    const outX = distFromCenter > 0.5 ? phys.x / distFromCenter : Math.cos(seed);
    const outZ = distFromCenter > 0.5 ? phys.z / distFromCenter : Math.sin(seed);
    goalX = outX * 42;
    goalZ = outZ * 42;
  } else {
    // Look for urgent repair or weapon pickup
    let bestPickup: PickupState | null = null;
    let bestPickupScore = Number.POSITIVE_INFINITY;
    const needRepair = hpRatio < 0.48;
    const needWeapon = !combat.specialWeapon;
    if (needRepair || needWeapon) {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (!p || !p.available) continue;
        const d = Math.hypot(p.x - phys.x, p.z - phys.z);
        const isRepair = p.weaponId === "nano_repair";
        if (needRepair && isRepair && d < 58) {
          const score = d * 0.45;
          if (score < bestPickupScore) {
            bestPickupScore = score;
            bestPickup = p;
          }
        } else if (needWeapon && d < 36) {
          if (d < bestPickupScore) {
            bestPickupScore = d;
            bestPickup = p;
          }
        }
      }
    }

    if (bestPickup) {
      goalX = bestPickup.x;
      goalZ = bestPickup.z;
      wantsPickup = true;
    } else if (mode === "core_control" && !furnaceActive && !furnaceWarning && distFromCenter > 9) {
      if (phys.y < FOUNDRY_PIT_LAYOUT.platformHeight - 0.8 && distFromCenter > 17) {
        const ramp = pickNearestRampEntry(phys.x, phys.z);
        goalX = ramp.x;
        goalZ = ramp.z;
      } else {
        goalX = Math.sin(simTime * 0.9 + (seed % 7)) * 4.5;
        goalZ = Math.cos(simTime * 0.9 + (seed % 7)) * 4.5;
      }
    } else if (targetEnemy) {
      const tx = targetEnemy.physics.x;
      const tz = targetEnemy.physics.z;
      if (combat.shockRamActive || (actor.config.ramMultiplier >= 1.35 && targetDist < 22)) {
        // Brawler / Shock Ram charges straight into target bumper
        goalX = tx;
        goalZ = tz;
      } else if (targetDist < 12) {
        // Circle-strafe so bots keep momentum instead of locking noses
        const dx = phys.x - tx;
        const dz = phys.z - tz;
        const d = Math.max(1, Math.hypot(dx, dz));
        const perpX = (-dz / d) * orbitSign;
        const perpZ = (dx / d) * orbitSign;
        goalX = phys.x + perpX * 18 + (dx / d) * 6;
        goalZ = phys.z + perpZ * 18 + (dz / d) * 6;
      } else {
        // Slight predictive lead against moving targets
        const lead = clamp(targetDist / 48, 0, 0.55);
        goalX = tx + targetEnemy.physics.vx * lead;
        goalZ = tz + targetEnemy.physics.vz * lead;
      }
    } else {
      // Smooth patrol orbit around mid-ring when no enemy is alive
      const angle = simTime * 0.55 + (seed % 360) * 0.01745;
      goalX = Math.cos(angle) * 34;
      goalZ = Math.sin(angle) * 34;
    }
  }

  // 4. Desired heading + obstacle/wall repulsion steering
  let dirX = goalX - phys.x;
  let dirZ = goalZ - phys.z;
  const goalDist = Math.hypot(dirX, dirZ);
  if (goalDist > 1e-3) {
    dirX /= goalDist;
    dirZ /= goalDist;
  } else {
    dirX = -Math.sin(phys.yaw);
    dirZ = -Math.cos(phys.yaw);
  }

  const avoid = { x: 0, z: 0 };

  // Octagonal perimeter wall avoidance
  const walls = FOUNDRY_PIT_LAYOUT.walls;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (!w) continue;
    const distToWall = w.distance - (phys.x * w.nx + phys.z * w.nz);
    if (distToWall < 12) {
      const strength = ((12 - distToWall) / 12) * 2.4;
      avoid.x -= w.nx * strength;
      avoid.z -= w.nz * strength;
    }
  }

  // Bunker, biome boulder, and ground-level retaining curb avoidance
  const bunkers = FOUNDRY_PIT_LAYOUT.bunkerObstacles;
  for (let i = 0; i < bunkers.length; i++) {
    const b = bunkers[i];
    if (b) addBoxRepulsion(phys.x, phys.z, phys.y, b, 7.5, 2.2, avoid);
  }
  const extras = getBiomeExtraObstacles(arenaId);
  for (let i = 0; i < extras.length; i++) {
    const b = extras[i];
    if (b) addBoxRepulsion(phys.x, phys.z, phys.y, b, 6.0, 1.8, avoid);
  }
  if (phys.y < FOUNDRY_PIT_LAYOUT.platformHeight - 0.8 && !(mode === "core_control" && wantsPickup === false)) {
    const curbs = FOUNDRY_PIT_LAYOUT.platformRetainingWalls;
    for (let i = 0; i < curbs.length; i++) {
      const b = curbs[i];
      if (b) addBoxRepulsion(phys.x, phys.z, phys.y, b, 5.2, 1.5, avoid);
    }
  }

  // Keep slight spacing from allies / prevent stacked collisions
  for (let i = 0; i < allActors.length; i++) {
    const other = allActors[i];
    if (!other || other.id === actor.id || !other.combat.alive) continue;
    if (isEnemy(actor, other, mode) && targetDist > 11) continue;
    const dx = phys.x - other.physics.x;
    const dz = phys.z - other.physics.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.1 && d < 6.5) {
      const s = ((6.5 - d) / 6.5) * 1.3;
      avoid.x += (dx / d) * s;
      avoid.z += (dz / d) * s;
    }
  }

  // Keep out of active furnace unless evacuating already handled
  if ((furnaceActive || furnaceWarning) && distFromCenter < furnaceDangerRadius + 3) {
    const outX = distFromCenter > 0.2 ? phys.x / distFromCenter : 1;
    const outZ = distFromCenter > 0.2 ? phys.z / distFromCenter : 0;
    avoid.x += outX * 2.5;
    avoid.z += outZ * 2.5;
  }

  const steerX = dirX + avoid.x;
  const steerZ = dirZ + avoid.z;
  const sinY = Math.sin(phys.yaw);
  const cosY = Math.cos(phys.yaw);
  // Vehicle forward at yaw is (-sinY, -cosY); left is (-cosY, sinY)
  const localFwd = steerX * -sinY + steerZ * -cosY;
  const localLeft = steerX * -cosY + steerZ * sinY;
  const steerAngleErr = Math.atan2(localLeft, localFwd);

  // Brief deterministic unstick pulse if pinned near zero speed
  const unstickCycle = (simTime + (seed % 11) * 0.37) % 4.0;
  const appearsStuck = phys.speed < 2.2 && unstickCycle > 3.15 && !wantsPickup;

  let steer = clamp(steerAngleErr * 1.75, -1, 1);
  let throttle = aggroBias;
  let brake = 0;
  let drift = false;
  let boost = false;

  if (appearsStuck) {
    throttle = 0;
    brake = 1;
    steer = orbitSign;
  } else {
    const absErr = Math.abs(steerAngleErr);
    if (absErr > 2.2 && phys.speed > 7) {
      throttle = 0.25;
      brake = 0.65;
    } else if (absErr > 0.72 && phys.speed > 11.5) {
      drift = true;
      throttle = aggroBias;
    }
    if (
      (mustFleeFurnace && phys.boost > 8) ||
      (absErr < 0.28 && goalDist > 18 && phys.boost > 24 && difficulty !== "easy")
    ) {
      boost = true;
    }
  }

  // 5. Weapons & signature ability triggers against nearest living enemy
  let firePrimary = false;
  let fireSpecial = false;
  let useAbility = false;

  if (targetEnemy) {
    const ex = targetEnemy.physics.x - phys.x;
    const ez = targetEnemy.physics.z - phys.z;
    const enemyFwd = ex * -sinY + ez * -cosY;
    const enemyLeft = ex * -cosY + ez * sinY;
    const enemyErr = Math.atan2(enemyLeft, enemyFwd);
    const absEnemyErr = Math.abs(enemyErr);

    if (targetDist < 58 && enemyFwd > 0 && absEnemyErr < aimConeRad) {
      // Slight rhythmic fire burst on easy mode so newcomers get breathing room
      firePrimary = difficulty === "easy" ? Math.sin(simTime * 5 + seed) > -0.15 : true;
    }

    const sp = combat.specialWeapon;
    if (sp && combat.specialCooldown <= 0) {
      if (sp === "nano_repair" && hpRatio < 0.72) fireSpecial = true;
      else if (sp === "aegis_shield" && hpRatio < 0.82 && targetDist < 34) fireSpecial = true;
      else if (sp === "homing_rocket" && targetDist < 62 && enemyFwd > 0 && absEnemyErr < 0.6) fireSpecial = true;
      else if (sp === "proximity_mine" && targetDist < 19) fireSpecial = true;
      else if ((sp === "emp" || sp === "tesla_arc" || sp === "gravity_pulse") && targetDist < 16.5) fireSpecial = true;
      else if (sp === "orbital_strike" && targetDist < 56) fireSpecial = true;
    }

    if (combat.abilityCooldown <= 0) {
      const ab = actor.config.signatureAbility;
      if (
        (ab === "fortress_mode" || ab === "aegis_bulwark" || ab === "cloak_shift") &&
        hpRatio < 0.7 &&
        targetDist < 36
      ) {
        useAbility = true;
      } else if (
        (ab === "shock_ram" || ab === "overdrive_surge" || ab === "phase_dash") &&
        targetDist < 28 &&
        enemyFwd > 0 &&
        absEnemyErr < 0.65
      ) {
        useAbility = true;
      } else if (ab === "artillery_slam" && targetDist < 15) {
        useAbility = true;
      }
    }
  } else if (combat.specialWeapon === "nano_repair" && hpRatio < 0.8 && combat.specialCooldown <= 0) {
    fireSpecial = true;
  }

  return {
    input: {
      throttle,
      brake,
      steer,
      drift,
      boost
    },
    firePrimary,
    fireSpecial,
    useAbility
  };
}
