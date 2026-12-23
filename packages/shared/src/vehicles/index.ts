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
  },
  raptor: {
    id: "raptor",
    displayName: "RAPTOR",
    role: "Drift Striker",
    maxHp: 115,
    topSpeed: 33,
    boostSpeed: 47,
    turnRate: 2.95,
    ramMultiplier: 0.9,
    signatureAbility: "overdrive_surge",
    accentHex: "#53B77B",
    chassisHex: "#1E2724",
    dimensions: {
      width: 2.18,
      height: 1.18,
      length: 4.6,
      wheelRadius: 0.44,
      wheelWidth: 0.36,
      wheelbase: 2.8,
      trackWidth: 2.05,
      groundClearance: 0.25,
      collisionRadius: 2.0
    },
    handling: {
      mass: 1200,
      acceleration: 24.5,
      brakeDeceleration: 39,
      reverseAcceleration: 15.5,
      maxReverseSpeed: 13.5,
      coastDrag: 3.1,
      steerResponse: 11.2,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 7.5
    },
    attachments: {
      muzzleLeft: { x: -0.66, y: 0.68, z: -2.08 },
      muzzleRight: { x: 0.66, y: 0.68, z: -2.08 },
      rocketHardpoint: { x: 0, y: 1.12, z: -0.35 },
      exhaustLeft: { x: -0.45, y: 0.44, z: 2.32 },
      exhaustRight: { x: 0.45, y: 0.44, z: 2.32 },
      mineDrop: { x: 0, y: 0.36, z: 2.55 },
      cameraAnchor: { x: 0, y: 1.32, z: 0 }
    }
  },
  phantom: {
    id: "phantom",
    displayName: "PHANTOM",
    role: "Stealth Recon",
    maxHp: 105,
    topSpeed: 35,
    boostSpeed: 49,
    turnRate: 2.75,
    ramMultiplier: 0.75,
    signatureAbility: "cloak_shift",
    accentHex: "#B87BFF",
    chassisHex: "#1A1924",
    dimensions: {
      width: 2.08,
      height: 1.1,
      length: 4.55,
      wheelRadius: 0.42,
      wheelWidth: 0.34,
      wheelbase: 2.78,
      trackWidth: 1.96,
      groundClearance: 0.22,
      collisionRadius: 1.92
    },
    handling: {
      mass: 1080,
      acceleration: 25.5,
      brakeDeceleration: 41,
      reverseAcceleration: 16,
      maxReverseSpeed: 14,
      coastDrag: 3.3,
      steerResponse: 12.0,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 7.8
    },
    attachments: {
      muzzleLeft: { x: -0.6, y: 0.62, z: -2.06 },
      muzzleRight: { x: 0.6, y: 0.62, z: -2.06 },
      rocketHardpoint: { x: 0, y: 1.04, z: -0.3 },
      exhaustLeft: { x: -0.4, y: 0.4, z: 2.3 },
      exhaustRight: { x: 0.4, y: 0.4, z: 2.3 },
      mineDrop: { x: 0, y: 0.34, z: 2.52 },
      cameraAnchor: { x: 0, y: 1.28, z: 0 }
    }
  },
  havoc: {
    id: "havoc",
    displayName: "HAVOC",
    role: "Demolition Brawler",
    maxHp: 165,
    topSpeed: 27,
    boostSpeed: 40,
    turnRate: 2.1,
    ramMultiplier: 1.35,
    signatureAbility: "artillery_slam",
    accentHex: "#F4B942",
    chassisHex: "#26211B",
    dimensions: {
      width: 2.55,
      height: 1.5,
      length: 5.05,
      wheelRadius: 0.52,
      wheelWidth: 0.44,
      wheelbase: 3.05,
      trackWidth: 2.38,
      groundClearance: 0.3,
      collisionRadius: 2.3
    },
    handling: {
      mass: 1900,
      acceleration: 19.0,
      brakeDeceleration: 32,
      reverseAcceleration: 12.5,
      maxReverseSpeed: 11.5,
      coastDrag: 2.8,
      steerResponse: 8.2,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 8.6
    },
    attachments: {
      muzzleLeft: { x: -0.86, y: 0.9, z: -2.22 },
      muzzleRight: { x: 0.86, y: 0.9, z: -2.22 },
      rocketHardpoint: { x: 0, y: 1.45, z: -0.1 },
      exhaustLeft: { x: -0.64, y: 0.52, z: 2.55 },
      exhaustRight: { x: 0.64, y: 0.52, z: 2.55 },
      mineDrop: { x: 0, y: 0.42, z: 2.78 },
      cameraAnchor: { x: 0, y: 1.62, z: 0 }
    }
  },
  warden: {
    id: "warden",
    displayName: "WARDEN",
    role: "Tactical Enforcer",
    maxHp: 175,
    topSpeed: 26,
    boostSpeed: 39,
    turnRate: 2.05,
    ramMultiplier: 1.25,
    signatureAbility: "aegis_bulwark",
    accentHex: "#69D2E7",
    chassisHex: "#1D2429",
    dimensions: {
      width: 2.6,
      height: 1.56,
      length: 5.15,
      wheelRadius: 0.52,
      wheelWidth: 0.46,
      wheelbase: 3.15,
      trackWidth: 2.44,
      groundClearance: 0.31,
      collisionRadius: 2.35
    },
    handling: {
      mass: 2050,
      acceleration: 18.2,
      brakeDeceleration: 33,
      reverseAcceleration: 12,
      maxReverseSpeed: 11,
      coastDrag: 2.8,
      steerResponse: 7.8,
      minSteerSpeed: 0.5,
      fullSteerSpeed: 8.8
    },
    attachments: {
      muzzleLeft: { x: -0.88, y: 0.94, z: -2.26 },
      muzzleRight: { x: 0.88, y: 0.94, z: -2.26 },
      rocketHardpoint: { x: 0, y: 1.52, z: -0.05 },
      exhaustLeft: { x: -0.66, y: 0.56, z: 2.6 },
      exhaustRight: { x: 0.66, y: 0.56, z: 2.6 },
      mineDrop: { x: 0, y: 0.42, z: 2.84 },
      cameraAnchor: { x: 0, y: 1.66, z: 0 }
    }
  }
} as const;

export const VEHICLE_IDS: readonly VehicleId[] = [
  "viper",
  "bruiser",
  "titan",
  "raptor",
  "phantom",
  "havoc",
  "warden"
];

export const LAUNCH_VEHICLE_IDS: readonly VehicleId[] = ["viper", "bruiser", "titan"];

export function getVehicleConfig(id: VehicleId): VehicleDefinition {
  return VEHICLE_CONFIGS[id];
}
