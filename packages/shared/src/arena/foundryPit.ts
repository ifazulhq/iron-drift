import { ARENA_CONSTANTS } from "../constants/index.js";
import type { CollisionEvent, ObstacleBox, VehicleSimState } from "../physics/types.js";

const INV_SQRT2 = Math.SQRT1_2;
const WALL_RESTITUTION = 0.28;
const WALL_SLIDE_DAMPING = 0.92;

export interface OctagonWallPlane {
  readonly id: string;
  /** Outward unit normal (points outside the arena). */
  readonly nx: number;
  readonly nz: number;
  /** Distance from origin to wall inner face along outward normal. */
  readonly distance: number;
  /** Center point of inner wall face (for rendering/debug). */
  readonly centerX: number;
  readonly centerZ: number;
  /** Y rotation in degrees so local +Z points inward toward origin. */
  readonly yawDeg: number;
  /** Wall face length along tangent. */
  readonly length: number;
  readonly height: number;
}

export interface RampDef {
  readonly id: string;
  /** Direction vector from outer ground (y=0) up to central platform (y=platformHeight). */
  readonly axis: "north" | "south" | "east" | "west";
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly lowCoord: number;
  readonly highCoord: number;
  readonly topY: number;
}

export interface BoostPadDef {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfLength: number;
  readonly dirX: number;
  readonly dirZ: number;
  readonly boostReward: number;
  readonly speedImpulse: number;
}

export interface SpawnPointDef {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly teamHint: "alpha" | "bravo";
}

export interface PickupLocationDef {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly slotType: "weapon" | "utility";
}

export interface FoundryPitLayout {
  readonly apothem: number;
  readonly wallHeight: number;
  readonly sideLength: number;
  readonly vertexRadius: number;
  readonly walls: readonly OctagonWallPlane[];
  readonly platformHalfSize: number;
  readonly platformHeight: number;
  readonly ramps: readonly RampDef[];
  readonly bunkerObstacles: readonly ObstacleBox[];
  readonly platformRetainingWalls: readonly ObstacleBox[];
  readonly furnaceRadius: number;
  readonly furnaceCenterY: number;
  readonly boostPads: readonly BoostPadDef[];
  readonly spawnPoints: readonly SpawnPointDef[];
  readonly pickupLocations: readonly PickupLocationDef[];
}

const APOTHEM = ARENA_CONSTANTS.SIZE_METERS * 0.5; // 70m -> 140m x 140m
const WALL_HEIGHT = ARENA_CONSTANTS.WALL_HEIGHT_METERS; // 8m
const SIDE_LENGTH = 2 * APOTHEM * Math.tan(Math.PI / 8); // ~57.99m
const VERTEX_RADIUS = APOTHEM / Math.cos(Math.PI / 8); // ~75.77m

const PLATFORM_HALF = ARENA_CONSTANTS.CENTRAL_PLATFORM_DIAMETER * 0.5; // 15m -> 30m platform
const PLATFORM_HEIGHT = ARENA_CONSTANTS.CENTRAL_PLATFORM_HEIGHT; // 2.5m
const RAMP_HALF_WIDTH = 5.5; // 11m wide ramp for comfortable drifting & Titan clearance
const RAMP_LENGTH = 12; // slopes from 15m to 27m (~11.7° grade)
const FURNACE_RADIUS = 5.5;

const WALL_SPECS: ReadonlyArray<{ id: string; nx: number; nz: number; yawDeg: number }> = [
  { id: "wall-n", nx: 0, nz: -1, yawDeg: 0 },
  { id: "wall-ne", nx: INV_SQRT2, nz: -INV_SQRT2, yawDeg: -45 },
  { id: "wall-e", nx: 1, nz: 0, yawDeg: -90 },
  { id: "wall-se", nx: INV_SQRT2, nz: INV_SQRT2, yawDeg: -135 },
  { id: "wall-s", nx: 0, nz: 1, yawDeg: 180 },
  { id: "wall-sw", nx: -INV_SQRT2, nz: INV_SQRT2, yawDeg: 135 },
  { id: "wall-w", nx: -1, nz: 0, yawDeg: 90 },
  { id: "wall-nw", nx: -INV_SQRT2, nz: -INV_SQRT2, yawDeg: 45 }
];

const OCTAGON_WALLS: readonly OctagonWallPlane[] = WALL_SPECS.map((s) => ({
  id: s.id,
  nx: s.nx,
  nz: s.nz,
  distance: APOTHEM,
  centerX: s.nx * APOTHEM,
  centerZ: s.nz * APOTHEM,
  yawDeg: s.yawDeg,
  length: SIDE_LENGTH,
  height: WALL_HEIGHT
}));

const RAMPS: readonly RampDef[] = [
  {
    id: "ramp-n",
    axis: "north",
    minX: -RAMP_HALF_WIDTH,
    maxX: RAMP_HALF_WIDTH,
    minZ: -(PLATFORM_HALF + RAMP_LENGTH),
    maxZ: -PLATFORM_HALF,
    lowCoord: -(PLATFORM_HALF + RAMP_LENGTH),
    highCoord: -PLATFORM_HALF,
    topY: PLATFORM_HEIGHT
  },
  {
    id: "ramp-s",
    axis: "south",
    minX: -RAMP_HALF_WIDTH,
    maxX: RAMP_HALF_WIDTH,
    minZ: PLATFORM_HALF,
    maxZ: PLATFORM_HALF + RAMP_LENGTH,
    lowCoord: PLATFORM_HALF + RAMP_LENGTH,
    highCoord: PLATFORM_HALF,
    topY: PLATFORM_HEIGHT
  },
  {
    id: "ramp-w",
    axis: "west",
    minX: -(PLATFORM_HALF + RAMP_LENGTH),
    maxX: -PLATFORM_HALF,
    minZ: -RAMP_HALF_WIDTH,
    maxZ: RAMP_HALF_WIDTH,
    lowCoord: -(PLATFORM_HALF + RAMP_LENGTH),
    highCoord: -PLATFORM_HALF,
    topY: PLATFORM_HEIGHT
  },
  {
    id: "ramp-e",
    axis: "east",
    minX: PLATFORM_HALF,
    maxX: PLATFORM_HALF + RAMP_LENGTH,
    minZ: -RAMP_HALF_WIDTH,
    maxZ: RAMP_HALF_WIDTH,
    lowCoord: PLATFORM_HALF + RAMP_LENGTH,
    highCoord: PLATFORM_HALF,
    topY: PLATFORM_HEIGHT
  }
];

/**
 * Corner curb segments around the raised 30m central platform (excluding the 4 ramp openings)
 * so vehicles at ground level cannot clip straight through the vertical 2.5m platform face.
 */
const RETAINING_CURBS: readonly ObstacleBox[] = [
  // North face left/right of north ramp
  { id: "plat-n-w", minX: -PLATFORM_HALF, maxX: -RAMP_HALF_WIDTH, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: -PLATFORM_HALF - 0.2, maxZ: -PLATFORM_HALF + 1.0 },
  { id: "plat-n-e", minX: RAMP_HALF_WIDTH, maxX: PLATFORM_HALF, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: -PLATFORM_HALF - 0.2, maxZ: -PLATFORM_HALF + 1.0 },
  // South face
  { id: "plat-s-w", minX: -PLATFORM_HALF, maxX: -RAMP_HALF_WIDTH, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: PLATFORM_HALF - 1.0, maxZ: PLATFORM_HALF + 0.2 },
  { id: "plat-s-e", minX: RAMP_HALF_WIDTH, maxX: PLATFORM_HALF, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: PLATFORM_HALF - 1.0, maxZ: PLATFORM_HALF + 0.2 },
  // West face
  { id: "plat-w-n", minX: -PLATFORM_HALF - 0.2, maxX: -PLATFORM_HALF + 1.0, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: -PLATFORM_HALF, maxZ: -RAMP_HALF_WIDTH },
  { id: "plat-w-s", minX: -PLATFORM_HALF - 0.2, maxX: -PLATFORM_HALF + 1.0, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: RAMP_HALF_WIDTH, maxZ: PLATFORM_HALF },
  // East face
  { id: "plat-e-n", minX: PLATFORM_HALF - 1.0, maxX: PLATFORM_HALF + 0.2, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: -PLATFORM_HALF, maxZ: -RAMP_HALF_WIDTH },
  { id: "plat-e-s", minX: PLATFORM_HALF - 1.0, maxX: PLATFORM_HALF + 0.2, minY: 0, maxY: PLATFORM_HEIGHT - 0.1, minZ: RAMP_HALF_WIDTH, maxZ: PLATFORM_HALF }
];

/**
 * Four symmetric L-shaped industrial pillar bunkers positioned in the four quadrants,
 * providing flanking cover while leaving generous high-speed drift lanes.
 */
const BUNKER_OBSTACLES: readonly ObstacleBox[] = [
  // NW L-bunker
  { id: "bunker-nw-a", minX: -41, maxX: -27, minY: 0, maxY: 5.2, minZ: -38, maxZ: -34.5 },
  { id: "bunker-nw-b", minX: -41, maxX: -37.5, minY: 0, maxY: 5.2, minZ: -34.5, maxZ: -25 },
  // NE L-bunker
  { id: "bunker-ne-a", minX: 27, maxX: 41, minY: 0, maxY: 5.2, minZ: -38, maxZ: -34.5 },
  { id: "bunker-ne-b", minX: 37.5, maxX: 41, minY: 0, maxY: 5.2, minZ: -34.5, maxZ: -25 },
  // SW L-bunker
  { id: "bunker-sw-a", minX: -41, maxX: -27, minY: 0, maxY: 5.2, minZ: 34.5, maxZ: 38 },
  { id: "bunker-sw-b", minX: -41, maxX: -37.5, minY: 0, maxY: 5.2, minZ: 25, maxZ: 34.5 },
  // SE L-bunker
  { id: "bunker-se-a", minX: 27, maxX: 41, minY: 0, maxY: 5.2, minZ: 34.5, maxZ: 38 },
  { id: "bunker-se-b", minX: 37.5, maxX: 41, minY: 0, maxY: 5.2, minZ: 25, maxZ: 34.5 }
];

const BOOST_PADS: readonly BoostPadDef[] = [
  {
    id: "boost-west",
    x: -46,
    z: 0,
    halfWidth: 3.0,
    halfLength: 6.5,
    dirX: 0,
    dirZ: -1,
    boostReward: 32,
    speedImpulse: 11
  },
  {
    id: "boost-east",
    x: 46,
    z: 0,
    halfWidth: 3.0,
    halfLength: 6.5,
    dirX: 0,
    dirZ: 1,
    boostReward: 32,
    speedImpulse: 11
  }
];

function yawFacingOrigin(x: number, z: number): number {
  // Vehicle forward at yaw=0 is (0, 0, -1); (-sin(yaw), -cos(yaw)) points at (-x, -z)
  return Math.atan2(x, z);
}

const SPAWN_COORDS: ReadonlyArray<{ id: string; x: number; z: number; team: "alpha" | "bravo" }> = [
  { id: "spawn-1", x: 0, z: 52, team: "alpha" },
  { id: "spawn-2", x: -34, z: 46, team: "alpha" },
  { id: "spawn-3", x: 34, z: 46, team: "alpha" },
  { id: "spawn-4", x: 0, z: -52, team: "bravo" },
  { id: "spawn-5", x: 34, z: -46, team: "bravo" },
  { id: "spawn-6", x: -34, z: -46, team: "bravo" }
];

const SPAWN_POINTS: readonly SpawnPointDef[] = SPAWN_COORDS.map((s) => ({
  id: s.id,
  x: s.x,
  y: 0,
  z: s.z,
  yaw: yawFacingOrigin(s.x, s.z),
  teamHint: s.team
}));

const PICKUP_LOCATIONS: readonly PickupLocationDef[] = [
  { id: "pickup-n-inner", x: 0, y: 0, z: -36, slotType: "weapon" },
  { id: "pickup-s-inner", x: 0, y: 0, z: 36, slotType: "weapon" },
  { id: "pickup-w-inner", x: -36, y: 0, z: 0, slotType: "weapon" },
  { id: "pickup-e-inner", x: 36, y: 0, z: 0, slotType: "weapon" },
  { id: "pickup-nw-outer", x: -20, y: 0, z: -54, slotType: "utility" },
  { id: "pickup-ne-outer", x: 20, y: 0, z: -54, slotType: "utility" },
  { id: "pickup-sw-outer", x: -20, y: 0, z: 54, slotType: "utility" },
  { id: "pickup-se-outer", x: 20, y: 0, z: 54, slotType: "utility" }
];

export const FOUNDRY_PIT_LAYOUT: FoundryPitLayout = {
  apothem: APOTHEM,
  wallHeight: WALL_HEIGHT,
  sideLength: SIDE_LENGTH,
  vertexRadius: VERTEX_RADIUS,
  walls: OCTAGON_WALLS,
  platformHalfSize: PLATFORM_HALF,
  platformHeight: PLATFORM_HEIGHT,
  ramps: RAMPS,
  bunkerObstacles: BUNKER_OBSTACLES,
  platformRetainingWalls: RETAINING_CURBS,
  furnaceRadius: FURNACE_RADIUS,
  furnaceCenterY: PLATFORM_HEIGHT,
  boostPads: BOOST_PADS,
  spawnPoints: SPAWN_POINTS,
  pickupLocations: PICKUP_LOCATIONS
};

/**
 * Computes exact ground elevation (y) for The Foundry Pit at horizontal point (x, z).
 * Returns platform height on the 30m central deck and linear ramp slope on all 4 ramps.
 */
export function sampleFoundryElevation(x: number, z: number): number {
  if (Math.abs(x) <= PLATFORM_HALF && Math.abs(z) <= PLATFORM_HALF) {
    return PLATFORM_HEIGHT;
  }

  for (let i = 0; i < RAMPS.length; i++) {
    const r = RAMPS[i];
    if (!r) continue;
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const coord = r.axis === "north" || r.axis === "south" ? z : x;
      const t = (coord - r.lowCoord) / (r.highCoord - r.lowCoord);
      const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
      return clamped * r.topY;
    }
  }

  return 0;
}

/**
 * Enforces octagonal 140m x 140m perimeter wall containment using all 8 inward planes.
 * Prevents escaping through flat or diagonal walls.
 */
export function resolveOctagonArenaBounds(
  state: VehicleSimState,
  radius: number,
  nowSec: number
): CollisionEvent | null {
  let hit = false;
  let lastNx = 0;
  let lastNz = 0;
  let maxClosing = 0;
  let contactX = state.x;
  let contactZ = state.z;

  for (let i = 0; i < OCTAGON_WALLS.length; i++) {
    const w = OCTAGON_WALLS[i];
    if (!w) continue;

    const maxDist = w.distance - radius;
    const dist = state.x * w.nx + state.z * w.nz;
    if (dist > maxDist) {
      const pen = dist - maxDist;
      state.x -= w.nx * pen;
      state.z -= w.nz * pen;

      // Inward normal is (-w.nx, -w.nz)
      const inNx = -w.nx;
      const inNz = -w.nz;
      const velOut = state.vx * w.nx + state.vz * w.nz;
      if (velOut > 0) {
        if (velOut > maxClosing) maxClosing = velOut;
        const impulse = (1 + WALL_RESTITUTION) * velOut;
        state.vx -= impulse * w.nx;
        state.vz -= impulse * w.nz;

        // Tangential scrape damping
        const tx = -w.nz;
        const tz = w.nx;
        const vt = state.vx * tx + state.vz * tz;
        const deltaT = vt * (WALL_SLIDE_DAMPING - 1);
        state.vx += deltaT * tx;
        state.vz += deltaT * tz;
      }

      lastNx = inNx;
      lastNz = inNz;
      contactX = state.x + w.nx * radius;
      contactZ = state.z + w.nz * radius;
      hit = true;
    }
  }

  if (!hit) return null;
  state.speed = Math.hypot(state.vx, state.vz);
  state.lastCollisionTime = nowSec;

  return {
    kind: "boundary",
    entityA: state.id,
    entityB: "foundry_perimeter",
    normalX: lastNx,
    normalZ: lastNz,
    contactX,
    contactZ,
    closingSpeed: maxClosing,
    timestamp: nowSec
  };
}

/**
 * Checks if horizontal coordinates (x, z) are strictly inside the octagonal arena.
 */
export function isInsideFoundryArena(x: number, z: number, margin = 0): boolean {
  for (let i = 0; i < OCTAGON_WALLS.length; i++) {
    const w = OCTAGON_WALLS[i];
    if (!w) continue;
    if (x * w.nx + z * w.nz > w.distance - margin) {
      return false;
    }
  }
  return true;
}

/**
 * Evaluates all static Foundry Pit camera/obstacle boxes.
 */
export const FOUNDRY_CAMERA_OBSTACLES: readonly ObstacleBox[] = [
  ...BUNKER_OBSTACLES,
  ...RETAINING_CURBS
];
