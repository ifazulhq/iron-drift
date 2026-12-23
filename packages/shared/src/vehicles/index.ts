import type { VehicleBaseStats, VehicleId } from "../types/index.js";
import type {
  AttachmentPoints,
  VehicleDimensions,
  VehicleHandlingParams
} from "../physics/types.js";

export interface VehicleDefinition extends VehicleBaseStats {
  readonly accentHex: string;
  readonly chassisHex: string;
  readonly dimensions: VehicleDimensions;
  readonly handling: VehicleHandlingParams;
  readonly attachments: AttachmentPoints;
}

export const VEHICLE_CONFIGS: Readonly<Record<VehicleId, VehicleDefinition>> = {
  viper: {
    id: "viper",
    displayName: "VIPER",
    role: "Light Interceptor",
    maxHp: 100,
    topSpeed: 34,
    boostSpeed: 48,
    turnRate: 2.8,
    ramMultiplier: 0.8,
    signatureAbility: "phase_dash",
    accentHex: "#39B9D8",
    chassisHex: "#202830",
    dimensions: {
      width: 2.1,
      height: 1.15,
      length: 4.5,
      wheelRadius: 0.42,
      wheelWidth: 0.34,
      wheelbase: 2.75,
      trackWidth: 1.98,
      groundClearance: 0.24,
      collisionRadius: 1.95
    },
    handling: {
      mass: 1100,
      acceleration: 25,
      brakeDeceleration: 40,
      reverseAcceleration: 16,
      maxReverseSpeed: 14,
      coastDrag: 3.4,
      steerResponse: 11.5,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 8
    },
    attachments: {
      muzzleLeft: { x: -0.62, y: 0.65, z: -2.05 },
      muzzleRight: { x: 0.62, y: 0.65, z: -2.05 },
      rocketHardpoint: { x: 0, y: 1.08, z: -0.4 },
      exhaustLeft: { x: -0.42, y: 0.42, z: 2.28 },
      exhaustRight: { x: 0.42, y: 0.42, z: 2.28 },
      mineDrop: { x: 0, y: 0.35, z: 2.5 },
      cameraAnchor: { x: 0, y: 1.3, z: 0 }
    }
  },
  bruiser: {
    id: "bruiser",
    displayName: "BRUISER",
    role: "Balanced Muscle",
    maxHp: 140,
    topSpeed: 29,
    boostSpeed: 42,
    turnRate: 2.3,
    ramMultiplier: 1.1,
    signatureAbility: "shock_ram",
    accentHex: "#E87532",
    chassisHex: "#262320",
    dimensions: {
      width: 2.35,
      height: 1.38,
      length: 4.85,
      wheelRadius: 0.48,
      wheelWidth: 0.4,
      wheelbase: 2.95,
      trackWidth: 2.2,
      groundClearance: 0.28,
      collisionRadius: 2.15
    },
    handling: {
      mass: 1550,
      acceleration: 20.5,
      brakeDeceleration: 34,
      reverseAcceleration: 13.5,
      maxReverseSpeed: 12,
      coastDrag: 3.0,
      steerResponse: 9.0,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 8.5
    },
    attachments: {
      muzzleLeft: { x: -0.78, y: 0.82, z: -2.15 },
      muzzleRight: { x: 0.78, y: 0.82, z: -2.15 },
      rocketHardpoint: { x: 0, y: 1.32, z: -0.2 },
      exhaustLeft: { x: -0.58, y: 0.46, z: 2.45 },
      exhaustRight: { x: 0.58, y: 0.46, z: 2.45 },
      mineDrop: { x: 0, y: 0.4, z: 2.68 },
      cameraAnchor: { x: 0, y: 1.48, z: 0 }
    }
  },
  titan: {
    id: "titan",
    displayName: "TITAN",
    role: "Heavy Juggernaut",
    maxHp: 200,
    topSpeed: 24,
    boostSpeed: 36,
    turnRate: 1.8,
    ramMultiplier: 1.5,
    signatureAbility: "fortress_mode",
    accentHex: "#E44949",
    chassisHex: "#1E2023",
    dimensions: {
      width: 2.85,
      height: 1.72,
      length: 5.5,
      wheelRadius: 0.58,
      wheelWidth: 0.5,
      wheelbase: 3.35,
      trackWidth: 2.68,
      groundClearance: 0.34,
      collisionRadius: 2.55
    },
    handling: {
      mass: 2400,
      acceleration: 16,
      brakeDeceleration: 28,
      reverseAcceleration: 11,
      maxReverseSpeed: 10,
      coastDrag: 2.6,
      steerResponse: 6.5,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 9
    },
    attachments: {
      muzzleLeft: { x: -1.0, y: 1.05, z: -2.4 },
      muzzleRight: { x: 1.0, y: 1.05, z: -2.4 },
      rocketHardpoint: { x: 0, y: 1.68, z: 0.0 },
      exhaustLeft: { x: -0.78, y: 1.45, z: 1.9 },
      exhaustRight: { x: 0.78, y: 1.45, z: 1.9 },
      mineDrop: { x: 0, y: 0.45, z: 3.0 },
      cameraAnchor: { x: 0, y: 1.85, z: 0 }
    }
  }
} as const;

export const VEHICLE_IDS: readonly VehicleId[] = ["viper", "bruiser", "titan"];

export function getVehicleConfig(id: VehicleId): VehicleDefinition {
  return VEHICLE_CONFIGS[id];
}
