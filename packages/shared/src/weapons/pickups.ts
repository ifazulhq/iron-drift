import { ARENA_CONSTANTS } from "../constants/index.js";
import { FOUNDRY_PIT_LAYOUT } from "../arena/foundryPit.js";
import type { VehicleCombatState } from "../combat/types.js";
import type { VehicleSimState } from "../physics/types.js";
import type { WeaponId } from "../types/index.js";

export type SpecialWeaponId = Exclude<WeaponId, "autocannon">;

export interface PickupState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly slotType: "weapon" | "utility";
  weaponId: SpecialWeaponId;
  available: boolean;
  respawnTimer: number;
}

const DEFAULT_COLLECTION_RADIUS = 3.2;
const WEAPON_ROTATION: readonly SpecialWeaponId[] = [
  "homing_rocket",
  "proximity_mine",
  "emp",
  "nano_repair"
];

const EXPANSION_WEAPON_ROTATION: readonly SpecialWeaponId[] = [
  "homing_rocket",
  "proximity_mine",
  "emp",
  "nano_repair",
  "tesla_arc",
  "aegis_shield",
  "orbital_strike",
  "gravity_pulse"
];

/**
 * Authoritative pickup manager covering spawn state, radius validation,
 * single-slot replacement policy, and exact 12-second respawn timers.
 */
export class PickupManager {
  readonly pickups: PickupState[] = [];
  private rotationCursor = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.pickups.length = 0;
    this.rotationCursor = 0;
    const locations = FOUNDRY_PIT_LAYOUT.pickupLocations;

    for (let i = 0; i < locations.length; i++) {
      const loc = locations[i];
      if (!loc) continue;
      const weaponId: SpecialWeaponId =
        loc.slotType === "utility"
          ? i % 2 === 0
            ? "nano_repair"
            : "emp"
          : i % 2 === 0
            ? "homing_rocket"
            : "proximity_mine";

      this.pickups.push({
        id: loc.id,
        x: loc.x,
        y: loc.y,
        z: loc.z,
        slotType: loc.slotType,
        weaponId,
        available: true,
        respawnTimer: 0
      });
    }
  }

  step(dt: number): void {
    if (dt <= 0) return;
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p || p.available) continue;
      p.respawnTimer = Math.max(0, p.respawnTimer - dt);
      if (p.respawnTimer === 0) {
        p.available = true;
      }
    }
  }

  /**
   * Checks if an alive vehicle can collect an available pickup pad.
   * Replaces any currently held special weapon consistently per MASTER_SPEC.
   */
  tryCollect(
    physics: VehicleSimState,
    combat: VehicleCombatState,
    collectionRadius = DEFAULT_COLLECTION_RADIUS,
    respawnSeconds: number = ARENA_CONSTANTS.PICKUP_RESPAWN_SECONDS,
    includeExpansionWeapons = false
  ): PickupState | null {
    if (!combat.alive) return null;
    const rSq = collectionRadius * collectionRadius;

    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p || !p.available) continue;

      const dx = physics.x - p.x;
      const dz = physics.z - p.z;
      const dy = Math.abs(physics.y - p.y);
      if (dy <= 2.2 && dx * dx + dz * dz <= rSq) {
        const collectedWeapon = p.weaponId;
        combat.specialWeapon = collectedWeapon;
        p.available = false;
        p.respawnTimer = respawnSeconds;
        // Cycle next weapon lightly on weapon pads for variety
        if (p.slotType === "weapon") {
          const pool = includeExpansionWeapons ? EXPANSION_WEAPON_ROTATION : WEAPON_ROTATION;
          const next = pool[this.rotationCursor % (includeExpansionWeapons ? pool.length : 2)];
          this.rotationCursor++;
          if (next) p.weaponId = next;
        }
        return p;
      }
    }

    return null;
  }
}
