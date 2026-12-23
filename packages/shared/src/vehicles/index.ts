import type { VehicleBaseStats, VehicleId } from "../types/index.js";

export const VEHICLE_CONFIGS: Readonly<Record<VehicleId, VehicleBaseStats>> = {
  viper: {
    id: "viper",
    displayName: "VIPER",
    role: "Light Interceptor",
    maxHp: 100,
    topSpeed: 34,
    boostSpeed: 48,
    turnRate: 2.8,
    ramMultiplier: 0.8,
    signatureAbility: "phase_dash"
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
    signatureAbility: "shock_ram"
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
    signatureAbility: "fortress_mode"
  }
} as const;

export const VEHICLE_IDS: readonly VehicleId[] = ["viper", "bruiser", "titan"];

export function getVehicleConfig(id: VehicleId): VehicleBaseStats {
  return VEHICLE_CONFIGS[id];
}
