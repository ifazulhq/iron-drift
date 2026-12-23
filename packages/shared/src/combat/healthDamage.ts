import { MATCH_CONSTANTS } from "../constants/index.js";
import type {
  DamageResult,
  DamageSource,
  HealingResult,
  VehicleCombatState
} from "./types.js";

const FORTRESS_DAMAGE_MULTIPLIER = 0.5;

export function createCombatState(id: string, maxHp: number): VehicleCombatState {
  return {
    id,
    hp: maxHp,
    maxHp,
    alive: true,
    deathTime: -100,
    lastDamagerId: null,
    lastDamageSource: null,
    lastDamageTime: -100,
    damagers: new Map(),
    specialWeapon: null,
    autocannonCooldown: 0,
    specialCooldown: 0,
    abilityCooldown: 0,
    abilityActiveTimer: 0,
    invulnTimer: 0,
    slowTimer: 0,
    slowFactor: 1.0,
    burnTimer: 0,
    burnDps: 0,
    burnAttackerId: null,
    shieldHp: 0,
    shieldTimer: 0,
    fortressActive: false,
    shockRamActive: false,
    phaseDashActive: false
  };
}

export function resetCombatState(
  state: VehicleCombatState,
  maxHp: number,
  spawnInvulnSec = 0
): void {
  state.maxHp = maxHp;
  state.hp = maxHp;
  state.alive = true;
  state.deathTime = -100;
  state.lastDamagerId = null;
  state.lastDamageSource = null;
  state.lastDamageTime = -100;
  state.damagers.clear();
  state.specialWeapon = null;
  state.autocannonCooldown = 0;
  state.specialCooldown = 0;
  state.abilityCooldown = 0;
  state.abilityActiveTimer = 0;
  state.invulnTimer = spawnInvulnSec;
  state.slowTimer = 0;
  state.slowFactor = 1.0;
  state.burnTimer = 0;
  state.burnDps = 0;
  state.burnAttackerId = null;
  state.shieldHp = 0;
  state.shieldTimer = 0;
  state.fortressActive = false;
  state.shockRamActive = false;
  state.phaseDashActive = false;
}

/**
 * Returns unique attacker IDs that damaged `target` within the 6-second assist window,
 * excluding both the victim and the killer receiving kill credit.
 */
export function computeAssists(
  target: VehicleCombatState,
  killerId: string | null,
  nowSec: number
): string[] {
  const windowSec = MATCH_CONSTANTS.ASSIST_WINDOW_SECONDS;
  const assists: string[] = [];

  for (const entry of target.damagers.values()) {
    if (entry.attackerId === target.id) continue;
    if (killerId && entry.attackerId === killerId) continue;
    if (nowSec - entry.lastTime <= windowSec && entry.amount > 0) {
      assists.push(entry.attackerId);
    }
  }
  return assists;
}

/**
 * Applies validated damage to a vehicle combat state.
 * Respects alive state, invulnerability (spawn/Phase Dash), Fortress 50% DR,
 * tracks last damager + 6s assist window, and guarantees elimination fires at most once.
 */
export function applyDamage(
  target: VehicleCombatState,
  rawAmount: number,
  source: DamageSource,
  attackerId: string | null,
  nowSec: number
): DamageResult {
  if (!target.alive || !Number.isFinite(rawAmount) || rawAmount <= 0) {
    return {
      applied: 0,
      eliminated: false,
      killerId: null,
      assistIds: [],
      source,
      targetId: target.id,
      remainingHp: target.hp
    };
  }

  // Invulnerability (spawn protection or Viper Phase Dash) blocks all damage
  if (target.invulnTimer > 0) {
    return {
      applied: 0,
      eliminated: false,
      killerId: null,
      assistIds: [],
      source,
      targetId: target.id,
      remainingHp: target.hp
    };
  }

  const mitigation = target.fortressActive ? FORTRESS_DAMAGE_MULTIPLIER : 1.0;
  let scaled = rawAmount * mitigation;

  // Aegis Shield absorption (absorbs incoming damage before hull HP)
  if (target.shieldHp > 0 && target.shieldTimer > 0) {
    const absorbed = Math.min(target.shieldHp, scaled);
    target.shieldHp = Math.max(0, target.shieldHp - absorbed);
    scaled -= absorbed;
    if (target.shieldHp === 0) target.shieldTimer = 0;
  }

  const applied = Math.min(target.hp, scaled);
  target.hp = Math.max(0, target.hp - applied);

  if (attackerId && attackerId !== target.id) {
    target.lastDamagerId = attackerId;
    target.lastDamageSource = source;
    target.lastDamageTime = nowSec;

    const existing = target.damagers.get(attackerId);
    if (existing) {
      existing.amount += applied;
      existing.lastTime = nowSec;
    } else {
      target.damagers.set(attackerId, {
        attackerId,
        amount: applied,
        lastTime: nowSec
      });
    }
  } else if (source === "furnace") {
    target.lastDamageSource = source;
    target.lastDamageTime = nowSec;
  }

  let eliminated = false;
  let killerId: string | null = null;
  let assistIds: string[] = [];

  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    target.deathTime = nowSec;
    eliminated = true;

    // Last damager within attribution window receives kill credit
    if (
      target.lastDamagerId &&
      nowSec - target.lastDamageTime <= MATCH_CONSTANTS.ASSIST_WINDOW_SECONDS
    ) {
      killerId = target.lastDamagerId;
    } else if (attackerId && attackerId !== target.id) {
      killerId = attackerId;
    }

    assistIds = computeAssists(target, killerId, nowSec);
  }

  return {
    applied,
    eliminated,
    killerId,
    assistIds,
    source,
    targetId: target.id,
    remainingHp: target.hp
  };
}

/**
 * Restores HP up to maxHp on an alive vehicle and optionally clears eligible debuffs.
 */
export function applyHealing(
  target: VehicleCombatState,
  rawAmount: number,
  removeDebuffs = false
): HealingResult {
  if (!target.alive || !Number.isFinite(rawAmount) || rawAmount <= 0) {
    return {
      healed: 0,
      debuffsCleared: false,
      remainingHp: target.hp
    };
  }

  const prevHp = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + rawAmount);
  const healed = target.hp - prevHp;

  let debuffsCleared = false;
  if (removeDebuffs) {
    if (target.slowTimer > 0 || target.burnTimer > 0) {
      debuffsCleared = true;
    }
    target.slowTimer = 0;
    target.slowFactor = 1.0;
    target.burnTimer = 0;
    target.burnDps = 0;
    target.burnAttackerId = null;
  }

  return {
    healed,
    debuffsCleared,
    remainingHp: target.hp
  };
}

export function applySlowDebuff(
  target: VehicleCombatState,
  slowFraction: number, // e.g. 0.40 for 40% slow
  durationSec: number
): void {
  if (!target.alive || target.invulnTimer > 0) return;
  const factor = Math.max(0.15, Math.min(1.0, 1.0 - slowFraction));
  target.slowFactor = Math.min(target.slowFactor, factor);
  target.slowTimer = Math.max(target.slowTimer, durationSec);
}

/**
 * Steps cooldowns, invulnerability, slow debuffs, and burn DoT ticks.
 */
export function stepCombatTimers(
  target: VehicleCombatState,
  dt: number,
  nowSec: number
): DamageResult | null {
  if (dt <= 0) return null;

  target.autocannonCooldown = Math.max(0, target.autocannonCooldown - dt);
  target.specialCooldown = Math.max(0, target.specialCooldown - dt);
  target.abilityCooldown = Math.max(0, target.abilityCooldown - dt);
  target.invulnTimer = Math.max(0, target.invulnTimer - dt);

  if (target.shieldTimer > 0) {
    target.shieldTimer = Math.max(0, target.shieldTimer - dt);
    if (target.shieldTimer === 0) {
      target.shieldHp = 0;
    }
  }

  if (target.abilityActiveTimer > 0) {
    target.abilityActiveTimer = Math.max(0, target.abilityActiveTimer - dt);
    if (target.abilityActiveTimer === 0) {
      target.fortressActive = false;
      target.shockRamActive = false;
      target.phaseDashActive = false;
    }
  }

  if (target.slowTimer > 0) {
    target.slowTimer = Math.max(0, target.slowTimer - dt);
    if (target.slowTimer === 0) {
      target.slowFactor = 1.0;
    }
  }

  if (target.burnTimer > 0 && target.alive) {
    const tickSec = Math.min(dt, target.burnTimer);
    target.burnTimer = Math.max(0, target.burnTimer - dt);
    const dmg = target.burnDps * tickSec;
    const res = applyDamage(target, dmg, "furnace", target.burnAttackerId, nowSec);
    if (target.burnTimer === 0) {
      target.burnDps = 0;
      target.burnAttackerId = null;
    }
    return res;
  }

  return null;
}
