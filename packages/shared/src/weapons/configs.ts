import type { WeaponId } from "../types/index.js";

export interface WeaponSpec {
  readonly id: WeaponId;
  readonly displayName: string;
  readonly cooldownSec: number;
  readonly damage: number;
  readonly projectileSpeed?: number;
  readonly maxLifetimeSec?: number;
  readonly hitRadius?: number;
  readonly splashRadius?: number;
  readonly coneDegrees?: number;
  readonly turnRateRadSec?: number;
  readonly armTimeSec?: number;
  readonly triggerRadius?: number;
  readonly knockUpImpulse?: number;
  readonly radius?: number;
  readonly slowFraction?: number;
  readonly debuffDurationSec?: number;
  readonly healAmount?: number;
}

export const WEAPON_CONFIGS: Readonly<Record<WeaponId, WeaponSpec>> = {
  autocannon: {
    id: "autocannon",
    displayName: "AUTOCANNON",
    cooldownSec: 0.2, // 5 rounds per second
    damage: 6,
    projectileSpeed: 96,
    maxLifetimeSec: 1.4,
    hitRadius: 1.8
  },
  homing_rocket: {
    id: "homing_rocket",
    displayName: "HOMING ROCKET",
    cooldownSec: 0.6,
    damage: 45,
    projectileSpeed: 42,
    maxLifetimeSec: 4.5,
    hitRadius: 1.6,
    splashRadius: 5.0,
    coneDegrees: 35,
    turnRateRadSec: 1.5
  },
  proximity_mine: {
    id: "proximity_mine",
    displayName: "PROXIMITY MINE",
    cooldownSec: 0.5,
    damage: 55,
    armTimeSec: 1.0,
    triggerRadius: 4.5,
    splashRadius: 4.8,
    knockUpImpulse: 9.5,
    maxLifetimeSec: 25
  },
  emp: {
    id: "emp",
    displayName: "EMP SHOCKWAVE",
    cooldownSec: 0.5,
    damage: 20,
    radius: 10.0,
    slowFraction: 0.4,
    debuffDurationSec: 2.5
  },
  nano_repair: {
    id: "nano_repair",
    displayName: "NANO-REPAIR",
    cooldownSec: 0.4,
    damage: 0,
    healAmount: 50
  },
  tesla_arc: {
    id: "tesla_arc",
    displayName: "TESLA ARC",
    cooldownSec: 0.7,
    damage: 26,
    radius: 18.0,
    slowFraction: 0.25,
    debuffDurationSec: 1.5
  },
  aegis_shield: {
    id: "aegis_shield",
    displayName: "AEGIS SHIELD",
    cooldownSec: 0.5,
    damage: 0,
    healAmount: 80,
    debuffDurationSec: 4.0
  },
  orbital_strike: {
    id: "orbital_strike",
    displayName: "ORBITAL STRIKE",
    cooldownSec: 0.9,
    damage: 70,
    splashRadius: 6.5,
    knockUpImpulse: 11.0
  },
  gravity_pulse: {
    id: "gravity_pulse",
    displayName: "GRAVITY PULSE",
    cooldownSec: 0.7,
    damage: 18,
    radius: 14.0,
    slowFraction: 0.3,
    debuffDurationSec: 2.0
  }
} as const;

export const SPECIAL_WEAPON_IDS: readonly Exclude<WeaponId, "autocannon">[] = [
  "homing_rocket",
  "proximity_mine",
  "emp",
  "nano_repair",
  "tesla_arc",
  "aegis_shield",
  "orbital_strike",
  "gravity_pulse"
];

export const LAUNCH_SPECIAL_WEAPON_IDS: readonly Exclude<WeaponId, "autocannon">[] = [
  "homing_rocket",
  "proximity_mine",
  "emp",
  "nano_repair"
];
