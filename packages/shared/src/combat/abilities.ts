import type { SignatureAbilityId } from "../types/index.js";
import type { VehicleSimState } from "../physics/types.js";
import type { VehicleCombatState } from "./types.js";

export interface AbilitySpec {
  readonly id: SignatureAbilityId;
  readonly displayName: string;
  readonly cooldownSec: number;
  readonly durationSec: number;
}

export const ABILITY_CONFIGS: Readonly<Record<SignatureAbilityId, AbilitySpec>> = {
  phase_dash: {
    id: "phase_dash",
    displayName: "PHASE DASH",
    cooldownSec: 6.0,
    durationSec: 0.35
  },
  shock_ram: {
    id: "shock_ram",
    displayName: "SHOCK RAM",
    cooldownSec: 8.0,
    durationSec: 2.0
  },
  fortress_mode: {
    id: "fortress_mode",
    displayName: "FORTRESS MODE",
    cooldownSec: 10.0,
    durationSec: 3.5
  },
  overdrive_surge: {
    id: "overdrive_surge",
    displayName: "OVERDRIVE SURGE",
    cooldownSec: 7.5,
    durationSec: 2.5
  },
  cloak_shift: {
    id: "cloak_shift",
    displayName: "CLOAK SHIFT",
    cooldownSec: 8.5,
    durationSec: 1.8
  },
  artillery_slam: {
    id: "artillery_slam",
    displayName: "ARTILLERY SLAM",
    cooldownSec: 9.0,
    durationSec: 1.2
  },
  aegis_bulwark: {
    id: "aegis_bulwark",
    displayName: "AEGIS BULWARK",
    cooldownSec: 11.0,
    durationSec: 4.0
  }
} as const;

export const SHOCK_RAM_DAMAGE_MULTIPLIER = 1.5;

/**
 * Validates and activates a vehicle's signature ability on the authoritative state.
 */
export function activateSignatureAbility(
  abilityId: SignatureAbilityId,
  physics: VehicleSimState,
  combat: VehicleCombatState,
  maxBoostSpeed: number
): boolean {
  if (!combat.alive || combat.abilityCooldown > 0) {
    return false;
  }

  const spec = ABILITY_CONFIGS[abilityId];
  combat.abilityCooldown = spec.cooldownSec;
  combat.abilityActiveTimer = spec.durationSec;

  const sinY = Math.sin(physics.yaw);
  const cosY = Math.cos(physics.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;

  if (abilityId === "phase_dash") {
    combat.phaseDashActive = true;
    combat.invulnTimer = Math.max(combat.invulnTimer, spec.durationSec);
    const dashSpeed = Math.min(maxBoostSpeed * 1.25, physics.speed + 26);
    physics.vx = fwdX * dashSpeed;
    physics.vz = fwdZ * dashSpeed;
    physics.speed = dashSpeed;
    return true;
  }

  if (abilityId === "shock_ram") {
    combat.shockRamActive = true;
    const lungeSpeed = Math.min(maxBoostSpeed * 1.1, Math.max(physics.speed + 14, 28));
    physics.vx = fwdX * lungeSpeed;
    physics.vz = fwdZ * lungeSpeed;
    physics.speed = lungeSpeed;
    return true;
  }

  if (abilityId === "fortress_mode") {
    combat.fortressActive = true;
    return true;
  }

  if (abilityId === "overdrive_surge") {
    physics.boost = 100;
    const surgeSpeed = Math.min(maxBoostSpeed * 1.15, physics.speed + 16);
    physics.vx = fwdX * surgeSpeed;
    physics.vz = fwdZ * surgeSpeed;
    physics.speed = surgeSpeed;
    return true;
  }

  if (abilityId === "cloak_shift") {
    combat.phaseDashActive = true;
    combat.invulnTimer = Math.max(combat.invulnTimer, 0.8);
    combat.slowTimer = 0;
    combat.slowFactor = 1.0;
    return true;
  }

  if (abilityId === "artillery_slam") {
    combat.shockRamActive = true;
    physics.vy = Math.max(physics.vy, 6.5);
    return true;
  }

  if (abilityId === "aegis_bulwark") {
    combat.fortressActive = true;
    combat.shieldHp = Math.max(combat.shieldHp, 80);
    combat.shieldTimer = Math.max(combat.shieldTimer, spec.durationSec);
    return true;
  }

  return false;
}
