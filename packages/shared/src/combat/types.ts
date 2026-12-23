import type { WeaponId } from "../types/index.js";

export type DamageSource =
  | "autocannon"
  | "homing_rocket"
  | "proximity_mine"
  | "emp"
  | "ram"
  | "furnace"
  | "ability";

export interface DamageAttributionEntry {
  attackerId: string;
  amount: number;
  lastTime: number;
}

export interface VehicleCombatState {
  id: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  deathTime: number;
  lastDamagerId: string | null;
  lastDamageSource: DamageSource | null;
  lastDamageTime: number;
  damagers: Map<string, DamageAttributionEntry>;
  specialWeapon: WeaponId | null;
  autocannonCooldown: number;
  specialCooldown: number;
  abilityCooldown: number;
  abilityActiveTimer: number;
  invulnTimer: number;
  slowTimer: number;
  slowFactor: number; // 1.0 normal, 0.6 when slowed 40%
  burnTimer: number;
  burnDps: number;
  burnAttackerId: string | null;
  shieldHp: number;
  shieldTimer: number;
  fortressActive: boolean;
  shockRamActive: boolean;
  phaseDashActive: boolean;
}

export interface DamageResult {
  readonly applied: number;
  readonly eliminated: boolean;
  readonly killerId: string | null;
  readonly assistIds: readonly string[];
  readonly source: DamageSource;
  readonly targetId: string;
  readonly remainingHp: number;
}

export interface HealingResult {
  readonly healed: number;
  readonly debuffsCleared: boolean;
  readonly remainingHp: number;
}

export interface WeaponHitEvent {
  readonly kind:
    | "autocannon"
    | "rocket_splash"
    | "mine"
    | "emp"
    | "ram"
    | "furnace"
    | "tesla_arc"
    | "orbital_strike"
    | "gravity_pulse";
  readonly sourceId: string;
  readonly attackerId: string | null;
  readonly targetId: string;
  readonly damage: number;
  readonly eliminated: boolean;
  readonly killerId: string | null;
  readonly assistIds: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ExplosionEvent {
  readonly kind:
    | "rocket"
    | "mine"
    | "emp"
    | "vehicle_wreck"
    | "tesla_arc"
    | "orbital_strike"
    | "gravity_pulse";
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly ownerId: string | null;
}

export interface ProjectileState {
  id: string;
  kind: "autocannon" | "homing_rocket";
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  hitRadius: number;
  splashRadius: number;
  age: number;
  maxLifetime: number;
  targetId: string | null;
  active: boolean;
}

export interface MineState {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  age: number;
  armTime: number;
  triggerRadius: number;
  damage: number;
  knockUpImpulse: number;
  maxLifetime: number;
  armed: boolean;
  active: boolean;
}
