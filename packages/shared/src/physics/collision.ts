import { PHYSICS_CONSTANTS } from "../constants/index.js";
import type { VehicleDefinition } from "../vehicles/index.js";
import type {
  ArenaBounds,
  CollisionEvent,
  ObstacleBox,
  VehicleSimState
} from "./types.js";

const WALL_RESTITUTION = 0.28;
const WALL_SLIDE_DAMPING = 0.92;
const VEHICLE_RESTITUTION = 0.42;
const DEFAULT_COLLISION_COOLDOWN_SEC = 0.35;

/**
 * Tracks pairwise collision cooldowns so sustained bumper contact
 * cannot trigger repeated ram damage or spam impact events.
 */
export class CollisionCooldownTracker {
  private readonly lastPairTime = new Map<string, number>();

  private makeKey(idA: string, idB: string): string {
    return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
  }

  canTrigger(
    idA: string,
    idB: string,
    nowSec: number,
    cooldownSec = DEFAULT_COLLISION_COOLDOWN_SEC
  ): boolean {
    const key = this.makeKey(idA, idB);
    const prev = this.lastPairTime.get(key);
    if (prev !== undefined && nowSec - prev < cooldownSec) {
      return false;
    }
    this.lastPairTime.set(key, nowSec);
    return true;
  }

  clear(): void {
    this.lastPairTime.clear();
  }
}

/**
 * Computes authoritative ramming damage per MASTER_SPEC.md:
 *   damage = (relativeSpeed - 10) * 1.8 * attackerRamMultiplier
 * triggered only when relative closing speed >= 12 m/s.
 *
 * NOTE: Not applied in Phase 1 driving prototype; ready for Phase 3 combat.
 */
export function calculateRamDamage(
  relativeClosingSpeed: number,
  attackerRamMultiplier: number
): number {
  if (relativeClosingSpeed < PHYSICS_CONSTANTS.RAM_MIN_CLOSING_SPEED) {
    return 0;
  }
  return Math.max(
    0,
    (relativeClosingSpeed - PHYSICS_CONSTANTS.RAM_SPEED_OFFSET) *
      PHYSICS_CONSTANTS.RAM_DAMAGE_COEFFICIENT *
      attackerRamMultiplier
  );
}

/**
 * Keeps a vehicle inside rectangular arena bounds with smooth wall-sliding.
 */
export function resolveArenaBounds(
  state: VehicleSimState,
  radius: number,
  bounds: ArenaBounds,
  nowSec: number
): CollisionEvent | null {
  const maxX = Math.max(radius, bounds.halfWidth - radius);
  const maxZ = Math.max(radius, bounds.halfDepth - radius);

  let hit = false;
  let normalX = 0;
  let normalZ = 0;
  let closingSpeed = 0;
  let contactX = state.x;
  let contactZ = state.z;

  if (state.x < -maxX) {
    state.x = -maxX;
    if (state.vx < 0) {
      closingSpeed = Math.max(closingSpeed, -state.vx);
      state.vx = -state.vx * WALL_RESTITUTION;
      state.vz *= WALL_SLIDE_DAMPING;
    }
    normalX = 1;
    contactX = -bounds.halfWidth;
    hit = true;
  } else if (state.x > maxX) {
    state.x = maxX;
    if (state.vx > 0) {
      closingSpeed = Math.max(closingSpeed, state.vx);
      state.vx = -state.vx * WALL_RESTITUTION;
      state.vz *= WALL_SLIDE_DAMPING;
    }
    normalX = -1;
    contactX = bounds.halfWidth;
    hit = true;
  }

  if (state.z < -maxZ) {
    state.z = -maxZ;
    if (state.vz < 0) {
      closingSpeed = Math.max(closingSpeed, -state.vz);
      state.vz = -state.vz * WALL_RESTITUTION;
      state.vx *= WALL_SLIDE_DAMPING;
    }
    normalZ = 1;
    contactZ = -bounds.halfDepth;
    hit = true;
  } else if (state.z > maxZ) {
    state.z = maxZ;
    if (state.vz > 0) {
      closingSpeed = Math.max(closingSpeed, state.vz);
      state.vz = -state.vz * WALL_RESTITUTION;
      state.vx *= WALL_SLIDE_DAMPING;
    }
    normalZ = -1;
    contactZ = bounds.halfDepth;
    hit = true;
  }

  if (!hit) return null;

  state.speed = Math.hypot(state.vx, state.vz);
  state.lastCollisionTime = nowSec;

  const nLen = Math.hypot(normalX, normalZ) || 1;
  return {
    kind: "boundary",
    entityA: state.id,
    entityB: "arena_bounds",
    normalX: normalX / nLen,
    normalZ: normalZ / nLen,
    contactX,
    contactZ,
    closingSpeed,
    timestamp: nowSec
  };
}

/**
 * Resolves a horizontal circle (vehicle) against an axis-aligned static obstacle box.
 */
export function resolveStaticObstacle(
  state: VehicleSimState,
  radius: number,
  obstacle: ObstacleBox,
  nowSec: number
): CollisionEvent | null {
  // Ignore obstacles well above/below the vehicle chassis
  if (state.y > obstacle.maxY || state.y + 1.5 < obstacle.minY) {
    return null;
  }

  const closestX = Math.max(obstacle.minX, Math.min(state.x, obstacle.maxX));
  const closestZ = Math.max(obstacle.minZ, Math.min(state.z, obstacle.maxZ));

  const dx = state.x - closestX;
  const dz = state.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return null;
  }

  let normalX = 0;
  let normalZ = 0;
  let penetration = 0;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    normalX = dx / dist;
    normalZ = dz / dist;
    penetration = radius - dist;
  } else {
    // Center lies inside obstacle: push out along nearest face
    const leftPen = Math.abs(state.x - obstacle.minX);
    const rightPen = Math.abs(obstacle.maxX - state.x);
    const topPen = Math.abs(state.z - obstacle.minZ);
    const bottomPen = Math.abs(obstacle.maxZ - state.z);
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) {
      normalX = -1;
      penetration = leftPen + radius;
    } else if (minPen === rightPen) {
      normalX = 1;
      penetration = rightPen + radius;
    } else if (minPen === topPen) {
      normalZ = -1;
      penetration = topPen + radius;
    } else {
      normalZ = 1;
      penetration = bottomPen + radius;
    }
  }

  state.x += normalX * penetration;
  state.z += normalZ * penetration;

  const velAlongNormal = state.vx * normalX + state.vz * normalZ;
  let closingSpeed = 0;

  if (velAlongNormal < 0) {
    closingSpeed = -velAlongNormal;
    const impulse = -(1 + WALL_RESTITUTION) * velAlongNormal;
    state.vx += impulse * normalX;
    state.vz += impulse * normalZ;

    // Gentle tangential friction so wall scraping bleeds a touch of speed
    const tx = -normalZ;
    const tz = normalX;
    const velAlongTangent = state.vx * tx + state.vz * tz;
    const dampedTangent = velAlongTangent * WALL_SLIDE_DAMPING;
    const tangentDelta = dampedTangent - velAlongTangent;
    state.vx += tangentDelta * tx;
    state.vz += tangentDelta * tz;
  }

  state.speed = Math.hypot(state.vx, state.vz);
  state.lastCollisionTime = nowSec;

  return {
    kind: "obstacle",
    entityA: state.id,
    entityB: obstacle.id,
    normalX,
    normalZ,
    contactX: closestX,
    contactZ: closestZ,
    closingSpeed,
    timestamp: nowSec
  };
}

/**
 * Resolves a collision between two vehicles with mass-weighted separation
 * and impulse knockback. Returns null if no overlap occurs.
 */
export function resolveVehicleCollision(
  a: VehicleSimState,
  configA: VehicleDefinition,
  b: VehicleSimState,
  configB: VehicleDefinition,
  nowSec: number,
  cooldownTracker?: CollisionCooldownTracker
): CollisionEvent | null {
  const minDist = configA.dimensions.collisionRadius + configB.dimensions.collisionRadius;
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let distSq = dx * dx + dz * dz;

  if (distSq >= minDist * minDist) {
    return null;
  }

  if (distSq < 1e-8) {
    // Deterministic separation axis if vehicles spawn on identical coordinates
    dx = 1;
    dz = 0;
    distSq = 1;
  }

  const dist = Math.sqrt(distSq);
  const normalX = dx / dist;
  const normalZ = dz / dist;
  const overlap = minDist - dist;

  const invMassA = 1 / configA.handling.mass;
  const invMassB = 1 / configB.handling.mass;
  const invMassSum = invMassA + invMassB;

  // Mass-weighted positional separation (heavier Titan pushes lighter Viper farther)
  const sepA = overlap * (invMassA / invMassSum);
  const sepB = overlap * (invMassB / invMassSum);
  a.x -= normalX * sepA;
  a.z -= normalZ * sepA;
  b.x += normalX * sepB;
  b.z += normalZ * sepB;

  // Relative velocity of B with respect to A along collision normal (A -> B)
  const relVx = b.vx - a.vx;
  const relVz = b.vz - a.vz;
  const velAlongNormal = relVx * normalX + relVz * normalZ;

  let closingSpeed = 0;
  if (velAlongNormal < 0) {
    closingSpeed = -velAlongNormal;
    const impulseMag = (-(1 + VEHICLE_RESTITUTION) * velAlongNormal) / invMassSum;
    const impulseX = impulseMag * normalX;
    const impulseZ = impulseMag * normalZ;

    a.vx -= impulseX * invMassA;
    a.vz -= impulseZ * invMassA;
    b.vx += impulseX * invMassB;
    b.vz += impulseZ * invMassB;

    // Extra subtle arcade knockback kick on hard impacts
    if (closingSpeed > PHYSICS_CONSTANTS.RAM_MIN_CLOSING_SPEED) {
      const kick = Math.min(6, (closingSpeed - PHYSICS_CONSTANTS.RAM_MIN_CLOSING_SPEED) * 0.25);
      a.vx -= normalX * kick * (invMassA / invMassSum) * 2;
      a.vz -= normalZ * kick * (invMassA / invMassSum) * 2;
      b.vx += normalX * kick * (invMassB / invMassSum) * 2;
      b.vz += normalZ * kick * (invMassB / invMassSum) * 2;
    }
  }

  a.speed = Math.hypot(a.vx, a.vz);
  b.speed = Math.hypot(b.vx, b.vz);
  a.lastCollisionTime = nowSec;
  b.lastCollisionTime = nowSec;

  if (cooldownTracker && !cooldownTracker.canTrigger(a.id, b.id, nowSec)) {
    return null;
  }

  return {
    kind: "vehicle",
    entityA: a.id,
    entityB: b.id,
    normalX,
    normalZ,
    contactX: a.x + normalX * configA.dimensions.collisionRadius,
    contactZ: a.z + normalZ * configA.dimensions.collisionRadius,
    closingSpeed,
    timestamp: nowSec
  };
}
