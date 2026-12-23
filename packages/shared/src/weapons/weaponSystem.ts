import { FOUNDRY_PIT_LAYOUT, isInsideFoundryArena } from "../arena/foundryPit.js";
import {
  applyDamage,
  applyHealing,
  applySlowDebuff
} from "../combat/healthDamage.js";
import type {
  ExplosionEvent,
  MineState,
  ProjectileState,
  VehicleCombatState,
  WeaponHitEvent
} from "../combat/types.js";
import type { ObstacleBox, VehicleSimState } from "../physics/types.js";
import { WEAPON_CONFIGS } from "./configs.js";

export interface CombatActor {
  readonly id: string;
  readonly physics: VehicleSimState;
  readonly combat: VehicleCombatState;
  readonly collisionRadius: number;
}

export interface WeaponStepResult {
  readonly hits: WeaponHitEvent[];
  readonly explosions: ExplosionEvent[];
}

function pointHitsBox(x: number, y: number, z: number, box: ObstacleBox, pad = 0.25): boolean {
  return (
    x >= box.minX - pad &&
    x <= box.maxX + pad &&
    y >= box.minY - pad &&
    y <= box.maxY + pad &&
    z >= box.minZ - pad &&
    z <= box.maxZ + pad
  );
}

/**
 * Selects the closest alive enemy within the forward acquisition cone (35° for Homing Rocket).
 */
export function findHomingTarget(
  ownerId: string,
  originX: number,
  originZ: number,
  forwardX: number,
  forwardZ: number,
  actors: readonly CombatActor[],
  coneDegrees = WEAPON_CONFIGS.homing_rocket.coneDegrees ?? 35,
  maxRange = 85
): CombatActor | null {
  const minCos = Math.cos((coneDegrees * Math.PI) / 180);
  const maxRangeSq = maxRange * maxRange;

  let best: CombatActor | null = null;
  let bestDistSq = maxRangeSq;

  for (let i = 0; i < actors.length; i++) {
    const actor = actors[i];
    if (!actor || actor.id === ownerId || !actor.combat.alive) continue;

    const dx = actor.physics.x - originX;
    const dz = actor.physics.z - originZ;
    const distSq = dx * dx + dz * dz;
    if (distSq > bestDistSq || distSq < 0.01) continue;

    const dist = Math.sqrt(distSq);
    const dot = (dx * forwardX + dz * forwardZ) / dist;
    if (dot >= minCos) {
      bestDistSq = distSq;
      best = actor;
    }
  }

  return best;
}

/**
 * Authoritative pure-TypeScript weapon & projectile simulation shared by
 * local Phase 3 combat and Phase 4 Colyseus server rooms.
 */
export class WeaponSystem {
  readonly projectiles: ProjectileState[] = [];
  readonly mines: MineState[] = [];
  private nextId = 1;
  private autocannonBarrelToggle = new Map<string, boolean>();

  clear(): void {
    this.projectiles.length = 0;
    this.mines.length = 0;
    this.autocannonBarrelToggle.clear();
  }

  private allocId(prefix: string): string {
    return `${prefix}-${this.nextId++}`;
  }

  /**
   * Fires the primary autocannon (infinite ammo, 5 rounds/sec, 6 damage).
   */
  fireAutocannon(actor: CombatActor): ProjectileState | null {
    if (!actor.combat.alive || actor.combat.autocannonCooldown > 0) {
      return null;
    }

    const spec = WEAPON_CONFIGS.autocannon;
    actor.combat.autocannonCooldown = spec.cooldownSec;

    const sinY = Math.sin(actor.physics.yaw);
    const cosY = Math.cos(actor.physics.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    const useRight = this.autocannonBarrelToggle.get(actor.id) ?? false;
    this.autocannonBarrelToggle.set(actor.id, !useRight);
    const sideOffset = useRight ? 0.7 : -0.7;

    const speed = spec.projectileSpeed ?? 96;
    const spawnX = actor.physics.x + fwdX * 2.4 + rightX * sideOffset;
    const spawnY = actor.physics.y + 0.85;
    const spawnZ = actor.physics.z + fwdZ * 2.4 + rightZ * sideOffset;

    const proj: ProjectileState = {
      id: this.allocId("ac"),
      kind: "autocannon",
      ownerId: actor.id,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      vx: fwdX * speed,
      vy: 0,
      vz: fwdZ * speed,
      damage: spec.damage,
      hitRadius: spec.hitRadius ?? 1.8,
      splashRadius: 0,
      age: 0,
      maxLifetime: spec.maxLifetimeSec ?? 1.4,
      targetId: null,
      active: true
    };
    this.projectiles.push(proj);
    return proj;
  }

  /**
   * Activates the actor's currently held special weapon slot.
   * Consumes the weapon upon successful activation.
   */
  fireSpecial(
    actor: CombatActor,
    actors: readonly CombatActor[],
    nowSec: number
  ): {
    activated: boolean;
    weapon: VehicleCombatState["specialWeapon"];
    projectile?: ProjectileState;
    mine?: MineState;
    hits: WeaponHitEvent[];
    explosions: ExplosionEvent[];
  } {
    const weapon = actor.combat.specialWeapon;
    const hits: WeaponHitEvent[] = [];
    const explosions: ExplosionEvent[] = [];

    if (!actor.combat.alive || !weapon || actor.combat.specialCooldown > 0) {
      return { activated: false, weapon: null, hits, explosions };
    }

    const sinY = Math.sin(actor.physics.yaw);
    const cosY = Math.cos(actor.physics.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;

    if (weapon === "homing_rocket") {
      const spec = WEAPON_CONFIGS.homing_rocket;
      const target = findHomingTarget(
        actor.id,
        actor.physics.x,
        actor.physics.z,
        fwdX,
        fwdZ,
        actors,
        spec.coneDegrees ?? 35
      );
      const speed = spec.projectileSpeed ?? 42;
      const proj: ProjectileState = {
        id: this.allocId("rk"),
        kind: "homing_rocket",
        ownerId: actor.id,
        x: actor.physics.x + fwdX * 2.6,
        y: actor.physics.y + 1.25,
        z: actor.physics.z + fwdZ * 2.6,
        vx: fwdX * speed,
        vy: 0,
        vz: fwdZ * speed,
        damage: spec.damage,
        hitRadius: spec.hitRadius ?? 1.6,
        splashRadius: spec.splashRadius ?? 5.0,
        age: 0,
        maxLifetime: spec.maxLifetimeSec ?? 4.5,
        targetId: target?.id ?? null,
        active: true
      };
      this.projectiles.push(proj);
      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, projectile: proj, hits, explosions };
    }

    if (weapon === "proximity_mine") {
      const spec = WEAPON_CONFIGS.proximity_mine;
      const mine: MineState = {
        id: this.allocId("mn"),
        ownerId: actor.id,
        x: actor.physics.x - fwdX * 3.1,
        y: actor.physics.y + 0.25,
        z: actor.physics.z - fwdZ * 3.1,
        age: 0,
        armTime: spec.armTimeSec ?? 1.0,
        triggerRadius: spec.triggerRadius ?? 4.5,
        damage: spec.damage,
        knockUpImpulse: spec.knockUpImpulse ?? 9.5,
        maxLifetime: spec.maxLifetimeSec ?? 25,
        armed: false,
        active: true
      };
      this.mines.push(mine);
      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, mine, hits, explosions };
    }

    if (weapon === "emp") {
      const spec = WEAPON_CONFIGS.emp;
      const radius = spec.radius ?? 10;
      const radiusSq = radius * radius;
      explosions.push({
        kind: "emp",
        x: actor.physics.x,
        y: actor.physics.y + 0.8,
        z: actor.physics.z,
        radius,
        ownerId: actor.id
      });

      for (let i = 0; i < actors.length; i++) {
        const other = actors[i];
        if (!other || other.id === actor.id || !other.combat.alive) continue;
        const dx = other.physics.x - actor.physics.x;
        const dz = other.physics.z - actor.physics.z;
        if (dx * dx + dz * dz <= radiusSq) {
          const dmgRes = applyDamage(other.combat, spec.damage, "emp", actor.id, nowSec);
          if (other.combat.invulnTimer <= 0) {
            other.physics.boost = 0; // Full boost drain per spec
            applySlowDebuff(
              other.combat,
              spec.slowFraction ?? 0.4,
              spec.debuffDurationSec ?? 2.5
            );
          }
          if (dmgRes.applied > 0 || dmgRes.eliminated) {
            hits.push({
              kind: "emp",
              sourceId: actor.id,
              attackerId: actor.id,
              targetId: other.id,
              damage: dmgRes.applied,
              eliminated: dmgRes.eliminated,
              killerId: dmgRes.killerId,
              assistIds: dmgRes.assistIds,
              x: other.physics.x,
              y: other.physics.y + 1,
              z: other.physics.z
            });
            if (dmgRes.eliminated) {
              explosions.push({
                kind: "vehicle_wreck",
                x: other.physics.x,
                y: other.physics.y + 1,
                z: other.physics.z,
                radius: 6,
                ownerId: actor.id
              });
            }
          }
        }
      }

      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, hits, explosions };
    }

    if (weapon === "nano_repair") {
      const spec = WEAPON_CONFIGS.nano_repair;
      applyHealing(actor.combat, spec.healAmount ?? 50, true);
      actor.physics.hp = actor.combat.hp;
      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, hits, explosions };
    }

    if (weapon === "tesla_arc") {
      const spec = WEAPON_CONFIGS.tesla_arc;
      const range = spec.radius ?? 18;
      const rangeSq = range * range;
      const candidates = actors
        .filter((other) => other.id !== actor.id && other.combat.alive)
        .map((other) => ({
          actor: other,
          distSq:
            (other.physics.x - actor.physics.x) ** 2 +
            (other.physics.z - actor.physics.z) ** 2
        }))
        .filter((c) => c.distSq <= rangeSq)
        .sort((a, b) => a.distSq - b.distSq)
        .slice(0, 3);

      explosions.push({
        kind: "tesla_arc",
        x: actor.physics.x,
        y: actor.physics.y + 1.0,
        z: actor.physics.z,
        radius: range,
        ownerId: actor.id
      });

      for (let i = 0; i < candidates.length; i++) {
        const target = candidates[i]?.actor;
        if (!target) continue;
        const scaledDmg = Math.round(spec.damage * Math.pow(0.7, i));
        const res = applyDamage(target.combat, scaledDmg, "ability", actor.id, nowSec);
        target.physics.hp = target.combat.hp;
        applySlowDebuff(target.combat, spec.slowFraction ?? 0.25, spec.debuffDurationSec ?? 1.5);
        if (res.applied > 0 || res.eliminated) {
          hits.push({
            kind: "tesla_arc",
            sourceId: actor.id,
            attackerId: actor.id,
            targetId: target.id,
            damage: res.applied,
            eliminated: res.eliminated,
            killerId: res.killerId,
            assistIds: res.assistIds,
            x: target.physics.x,
            y: target.physics.y + 1,
            z: target.physics.z
          });
        }
      }

      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, hits, explosions };
    }

    if (weapon === "aegis_shield") {
      const spec = WEAPON_CONFIGS.aegis_shield;
      actor.combat.shieldHp = Math.max(actor.combat.shieldHp, spec.healAmount ?? 80);
      actor.combat.shieldTimer = Math.max(actor.combat.shieldTimer, spec.debuffDurationSec ?? 4.0);
      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, hits, explosions };
    }

    if (weapon === "orbital_strike") {
      const spec = WEAPON_CONFIGS.orbital_strike;
      const target = findHomingTarget(actor.id, actor.physics.x, actor.physics.z, fwdX, fwdZ, actors, 60, 70);
      const strikeX = target ? target.physics.x : actor.physics.x + fwdX * 26;
      const strikeZ = target ? target.physics.z : actor.physics.z + fwdZ * 26;
      const radius = spec.splashRadius ?? 6.5;
      const rSq = radius * radius;

      explosions.push({
        kind: "orbital_strike",
        x: strikeX,
        y: actor.physics.y + 0.5,
        z: strikeZ,
        radius,
        ownerId: actor.id
      });

      for (let i = 0; i < actors.length; i++) {
        const other = actors[i];
        if (!other || other.id === actor.id || !other.combat.alive) continue;
        const dx = other.physics.x - strikeX;
        const dz = other.physics.z - strikeZ;
        if (dx * dx + dz * dz <= rSq) {
          const res = applyDamage(other.combat, spec.damage, "ability", actor.id, nowSec);
          other.physics.hp = other.combat.hp;
          if (other.combat.invulnTimer <= 0) {
            other.physics.vy = Math.max(other.physics.vy, spec.knockUpImpulse ?? 11.0);
          }
          if (res.applied > 0 || res.eliminated) {
            hits.push({
              kind: "orbital_strike",
              sourceId: actor.id,
              attackerId: actor.id,
              targetId: other.id,
              damage: res.applied,
              eliminated: res.eliminated,
              killerId: res.killerId,
              assistIds: res.assistIds,
              x: other.physics.x,
              y: other.physics.y + 1,
              z: other.physics.z
            });
          }
        }
      }

      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, hits, explosions };
    }

    if (weapon === "gravity_pulse") {
      const spec = WEAPON_CONFIGS.gravity_pulse;
      const radius = spec.radius ?? 14;
      const rSq = radius * radius;

      explosions.push({
        kind: "gravity_pulse",
        x: actor.physics.x,
        y: actor.physics.y + 0.8,
        z: actor.physics.z,
        radius,
        ownerId: actor.id
      });

      for (let i = 0; i < actors.length; i++) {
        const other = actors[i];
        if (!other || other.id === actor.id || !other.combat.alive) continue;
        const dx = actor.physics.x - other.physics.x;
        const dz = actor.physics.z - other.physics.z;
        const distSq = dx * dx + dz * dz;
        if (distSq <= rSq && distSq > 0.01) {
          const dist = Math.sqrt(distSq);
          if (other.combat.invulnTimer <= 0) {
            other.physics.vx += (dx / dist) * 14;
            other.physics.vz += (dz / dist) * 14;
            applySlowDebuff(other.combat, spec.slowFraction ?? 0.3, spec.debuffDurationSec ?? 2.0);
          }
          const res = applyDamage(other.combat, spec.damage, "ability", actor.id, nowSec);
          other.physics.hp = other.combat.hp;
          if (res.applied > 0 || res.eliminated) {
            hits.push({
              kind: "gravity_pulse",
              sourceId: actor.id,
              attackerId: actor.id,
              targetId: other.id,
              damage: res.applied,
              eliminated: res.eliminated,
              killerId: res.killerId,
              assistIds: res.assistIds,
              x: other.physics.x,
              y: other.physics.y + 1,
              z: other.physics.z
            });
          }
        }
      }

      actor.combat.specialWeapon = null;
      actor.combat.specialCooldown = spec.cooldownSec;
      return { activated: true, weapon, hits, explosions };
    }

    return { activated: false, weapon: null, hits, explosions };
  }

  /**
   * Advances projectiles (including homing rocket steering) and proximity mines.
   */
  step(
    dt: number,
    actors: readonly CombatActor[],
    nowSec: number
  ): WeaponStepResult {
    const hits: WeaponHitEvent[] = [];
    const explosions: ExplosionEvent[] = [];
    const obstacles = FOUNDRY_PIT_LAYOUT.bunkerObstacles;

    // --- Projectiles ---
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p || !p.active) {
        this.projectiles.splice(i, 1);
        continue;
      }

      p.age += dt;
      if (p.age >= p.maxLifetime) {
        if (p.kind === "homing_rocket") {
          this.detonateSplash(
            p.x,
            p.y,
            p.z,
            p.splashRadius,
            p.damage,
            p.ownerId,
            p.id,
            "rocket",
            actors,
            nowSec,
            hits,
            explosions
          );
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Homing steering (1.5 rad/s toward locked target)
      if (p.kind === "homing_rocket" && p.targetId) {
        const target = actors.find((a) => a.id === p.targetId && a.combat.alive);
        if (target) {
          const speed = Math.hypot(p.vx, p.vz) || (WEAPON_CONFIGS.homing_rocket.projectileSpeed ?? 42);
          const curAngle = Math.atan2(p.vx, p.vz);
          const desiredAngle = Math.atan2(target.physics.x - p.x, target.physics.z - p.z);
          let delta = desiredAngle - curAngle;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          const maxTurn = (WEAPON_CONFIGS.homing_rocket.turnRateRadSec ?? 1.5) * dt;
          const nextAngle = curAngle + Math.max(-maxTurn, Math.min(maxTurn, delta));
          p.vx = Math.sin(nextAngle) * speed;
          p.vz = Math.cos(nextAngle) * speed;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // Perimeter wall or bunker impact
      let hitSolid = !isInsideFoundryArena(p.x, p.z, 0.2);
      if (!hitSolid) {
        for (let b = 0; b < obstacles.length; b++) {
          const obs = obstacles[b];
          if (obs && pointHitsBox(p.x, p.y, p.z, obs)) {
            hitSolid = true;
            break;
          }
        }
      }

      if (hitSolid) {
        if (p.kind === "homing_rocket") {
          this.detonateSplash(
            p.x,
            p.y,
            p.z,
            p.splashRadius,
            p.damage,
            p.ownerId,
            p.id,
            "rocket",
            actors,
            nowSec,
            hits,
            explosions
          );
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Vehicle hit check (owner is immune to own projectile)
      let hitActor: CombatActor | null = null;
      for (let a = 0; a < actors.length; a++) {
        const actor = actors[a];
        if (!actor || actor.id === p.ownerId || !actor.combat.alive) continue;
        const dx = actor.physics.x - p.x;
        const dz = actor.physics.z - p.z;
        const sumR = actor.collisionRadius + p.hitRadius;
        if (dx * dx + dz * dz <= sumR * sumR) {
          hitActor = actor;
          break;
        }
      }

      if (hitActor) {
        if (p.kind === "autocannon") {
          const res = applyDamage(hitActor.combat, p.damage, "autocannon", p.ownerId, nowSec);
          hitActor.physics.hp = hitActor.combat.hp;
          if (res.applied > 0 || res.eliminated) {
            hits.push({
              kind: "autocannon",
              sourceId: p.id,
              attackerId: p.ownerId,
              targetId: hitActor.id,
              damage: res.applied,
              eliminated: res.eliminated,
              killerId: res.killerId,
              assistIds: res.assistIds,
              x: p.x,
              y: p.y,
              z: p.z
            });
            if (res.eliminated) {
              explosions.push({
                kind: "vehicle_wreck",
                x: hitActor.physics.x,
                y: hitActor.physics.y + 1,
                z: hitActor.physics.z,
                radius: 6,
                ownerId: p.ownerId
              });
            }
          }
        } else {
          this.detonateSplash(
            p.x,
            p.y,
            p.z,
            p.splashRadius,
            p.damage,
            p.ownerId,
            p.id,
            "rocket",
            actors,
            nowSec,
            hits,
            explosions
          );
        }
        this.projectiles.splice(i, 1);
      }
    }

    // --- Proximity Mines ---
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (!m || !m.active) {
        this.mines.splice(i, 1);
        continue;
      }

      m.age += dt;
      if (m.age >= m.maxLifetime) {
        this.mines.splice(i, 1);
        continue;
      }

      if (!m.armed && m.age >= m.armTime) {
        m.armed = true;
      }

      if (!m.armed) continue;

      const trigSq = m.triggerRadius * m.triggerRadius;
      let triggered = false;

      for (let a = 0; a < actors.length; a++) {
        const actor = actors[a];
        if (!actor || !actor.combat.alive) continue;
        // Owner won't self-trigger their own mine until slightly later
        if (actor.id === m.ownerId && m.age < m.armTime + 2.0) continue;

        const dx = actor.physics.x - m.x;
        const dz = actor.physics.z - m.z;
        if (dx * dx + dz * dz <= trigSq) {
          triggered = true;
          break;
        }
      }

      if (triggered) {
        this.detonateSplash(
          m.x,
          m.y,
          m.z,
          m.triggerRadius,
          m.damage,
          m.ownerId,
          m.id,
          "mine",
          actors,
          nowSec,
          hits,
          explosions,
          m.knockUpImpulse
        );
        this.mines.splice(i, 1);
      }
    }

    return { hits, explosions };
  }

  private detonateSplash(
    x: number,
    y: number,
    z: number,
    radius: number,
    damage: number,
    ownerId: string,
    sourceId: string,
    kind: "rocket" | "mine",
    actors: readonly CombatActor[],
    nowSec: number,
    hits: WeaponHitEvent[],
    explosions: ExplosionEvent[],
    knockUpImpulse = 0
  ): void {
    explosions.push({
      kind,
      x,
      y,
      z,
      radius,
      ownerId
    });

    const rSq = radius * radius;
    const damageSource = kind === "rocket" ? "homing_rocket" : "proximity_mine";
    const hitKind = kind === "rocket" ? "rocket_splash" : "mine";

    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      if (!actor || !actor.combat.alive || actor.id === ownerId) continue;

      const dx = actor.physics.x - x;
      const dz = actor.physics.z - z;
      const distSq = dx * dx + dz * dz;
      const effectiveRadius = radius + actor.collisionRadius * 0.5;
      if (distSq > effectiveRadius * effectiveRadius) continue;

      const res = applyDamage(actor.combat, damage, damageSource, ownerId, nowSec);
      actor.physics.hp = actor.combat.hp;

      if (knockUpImpulse > 0 && actor.combat.invulnTimer <= 0) {
        actor.physics.vy = Math.max(actor.physics.vy, knockUpImpulse);
      } else if (distSq > 0.01 && rSq > 0 && actor.combat.invulnTimer <= 0) {
        // Light radial splash push on rocket impacts
        const dist = Math.sqrt(distSq);
        actor.physics.vx += (dx / dist) * 5.5;
        actor.physics.vz += (dz / dist) * 5.5;
      }

      if (res.applied > 0 || res.eliminated) {
        hits.push({
          kind: hitKind,
          sourceId,
          attackerId: ownerId,
          targetId: actor.id,
          damage: res.applied,
          eliminated: res.eliminated,
          killerId: res.killerId,
          assistIds: res.assistIds,
          x: actor.physics.x,
          y: actor.physics.y + 1,
          z: actor.physics.z
        });
        if (res.eliminated) {
          explosions.push({
            kind: "vehicle_wreck",
            x: actor.physics.x,
            y: actor.physics.y + 1,
            z: actor.physics.z,
            radius: 6,
            ownerId
          });
        }
      }
    }
  }
}
