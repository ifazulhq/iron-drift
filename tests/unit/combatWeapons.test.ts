import { describe, expect, it } from "vitest";
import {
  PickupManager,
  WeaponSystem,
  activateSignatureAbility,
  applyDamage,
  applyHealing,
  applySlowDebuff,
  createCombatState,
  createVehicleState,
  findHomingTarget,
  getVehicleConfig,
  stepCombatTimers,
  type CombatActor
} from "../../packages/shared/src/index.js";

function makeActor(
  id: string,
  vehicleId: "viper" | "bruiser" | "titan",
  x = 0,
  z = 0,
  yaw = 0
): CombatActor {
  const cfg = getVehicleConfig(vehicleId);
  return {
    id,
    physics: createVehicleState(id, cfg, x, 0, z, yaw),
    combat: createCombatState(id, cfg.maxHp),
    collisionRadius: cfg.dimensions.collisionRadius
  };
}

describe("Phase 3 — Combat & Weapon Systems", () => {
  it("handles damage validation, elimination once, kill credit, and 6s assist window", () => {
    const victim = createCombatState("v", 100);

    // Invalid / zero damage ignored
    expect(applyDamage(victim, -10, "autocannon", "a1", 0).applied).toBe(0);
    expect(applyDamage(victim, Number.NaN, "autocannon", "a1", 0).applied).toBe(0);

    // Early assist at t=0 expires before kill at t=10
    applyDamage(victim, 20, "autocannon", "stale", 0);
    // Valid assist at t=6 (within 6s of t=10)
    applyDamage(victim, 30, "autocannon", "helper", 6);
    // Finishing blow at t=10 by killer
    const kill = applyDamage(victim, 80, "homing_rocket", "killer", 10);

    expect(kill.eliminated).toBe(true);
    expect(kill.applied).toBe(50);
    expect(kill.remainingHp).toBe(0);
    expect(kill.killerId).toBe("killer");
    expect(kill.assistIds).toEqual(["helper"]);

    // Subsequent damage on dead target produces zero duplicate eliminations
    const second = applyDamage(victim, 50, "autocannon", "killer", 11);
    expect(second.applied).toBe(0);
    expect(second.eliminated).toBe(false);
  });

  it("heals up to maxHp, removes slow/burn debuffs, and blocks healing when dead", () => {
    const c = createCombatState("p", 100);
    c.hp = 30;
    c.burnTimer = 2.0;
    c.burnDps = 10;
    applySlowDebuff(c, 0.4, 2.5);

    const res = applyHealing(c, 50, true);
    expect(res.healed).toBe(50);
    expect(res.remainingHp).toBe(80);
    expect(res.debuffsCleared).toBe(true);
    expect(c.slowTimer).toBe(0);
    expect(c.slowFactor).toBe(1.0);
    expect(c.burnTimer).toBe(0);

    c.alive = false;
    c.hp = 0;
    expect(applyHealing(c, 50, true).healed).toBe(0);
  });

  it("enforces autocannon 5 rps cooldown, 6 damage, and owner immunity", () => {
    const weapons = new WeaponSystem();
    const attacker = makeActor("a", "bruiser", 0, 0, 0); // faces -Z
    const enemy = makeActor("e", "viper", 0, -10, 0);
    const actors = [attacker, enemy];

    const shot1 = weapons.fireAutocannon(attacker);
    expect(shot1).not.toBeNull();
    // Immediate refire blocked by 0.2s cooldown
    expect(weapons.fireAutocannon(attacker)).toBeNull();

    // Advance cooldown 0.21s -> can fire again
    stepCombatTimers(attacker.combat, 0.21, 0.21);
    expect(weapons.fireAutocannon(attacker)).not.toBeNull();

    // Step projectiles until hit
    let totalDamage = 0;
    for (let i = 0; i < 30; i++) {
      const res = weapons.step(1 / 60, actors, i / 60);
      for (const h of res.hits) {
        expect(h.targetId).toBe("e");
        totalDamage += h.damage;
      }
    }
    expect(totalDamage).toBe(12); // Two hits × 6 damage
    expect(attacker.combat.hp).toBe(attacker.combat.maxHp);
  });

  it("acquires homing target inside 35° cone and deals 45 splash damage within 5m", () => {
    const shooter = makeActor("s", "bruiser", 0, 0, 0); // faces -Z (0, -1)
    const inCone = makeActor("in", "viper", 5, -20, 0); // ~14° off axis
    const outside = makeActor("out", "viper", 25, -10, 0); // ~68° off axis

    const locked = findHomingTarget("s", 0, 0, 0, -1, [shooter, outside, inCone], 35);
    expect(locked?.id).toBe("in");

    const weapons = new WeaponSystem();
    shooter.combat.specialWeapon = "homing_rocket";
    const fire = weapons.fireSpecial(shooter, [shooter, inCone], 0);
    expect(fire.activated).toBe(true);
    expect(fire.projectile?.targetId).toBe("in");
    expect(shooter.combat.specialWeapon).toBeNull();

    let rocketDmg = 0;
    for (let i = 0; i < 120; i++) {
      const step = weapons.step(1 / 60, [shooter, inCone], i / 60);
      for (const h of step.hits) rocketDmg += h.damage;
    }
    expect(rocketDmg).toBe(45);
  });

  it("arms proximity mine after 1s, detonates on entry for 55 damage + knock-up impulse", () => {
    const weapons = new WeaponSystem();
    const owner = makeActor("o", "bruiser", 0, 0, 0); // mine drops at z=+3.1
    const enemy = makeActor("e", "titan", 0, 4.0, 0);
    const actors = [owner, enemy];

    owner.combat.specialWeapon = "proximity_mine";
    const drop = weapons.fireSpecial(owner, actors, 0);
    expect(drop.activated).toBe(true);
    expect(drop.mine?.armed).toBe(false);

    // Before 1.0s arming completes, enemy standing over mine does not trigger it
    const early = weapons.step(0.5, actors, 0.5);
    expect(early.hits.length).toBe(0);

    // Cross 1.0s arming mark -> arms and detonates
    const armed = weapons.step(0.6, actors, 1.1);
    expect(armed.hits.length).toBe(1);
    expect(armed.hits[0]?.damage).toBe(55);
    expect(enemy.physics.vy).toBeGreaterThan(0); // knock-up applied
  });

  it("applies EMP 10m radius, 20 damage, full boost drain, and 40% slow for 2.5s", () => {
    const weapons = new WeaponSystem();
    const user = makeActor("u", "viper", 0, 0, 0);
    const near = makeActor("n", "bruiser", 7, 0, 0); // within 10m
    const far = makeActor("f", "bruiser", 18, 0, 0); // outside 10m
    near.physics.boost = 95;
    far.physics.boost = 95;

    user.combat.specialWeapon = "emp";
    const res = weapons.fireSpecial(user, [user, near, far], 0);
    expect(res.activated).toBe(true);
    expect(res.hits.length).toBe(1);
    expect(res.hits[0]?.damage).toBe(20);
    expect(near.physics.boost).toBe(0);
    expect(near.combat.slowFactor).toBeCloseTo(0.6, 4);
    expect(near.combat.slowTimer).toBeCloseTo(2.5, 2);
    expect(far.physics.boost).toBe(95);
    expect(far.combat.slowTimer).toBe(0);
  });

  it("activates signature abilities with cooldowns and Fortress 50% damage reduction", () => {
    const viper = makeActor("v", "viper");
    expect(activateSignatureAbility("phase_dash", viper.physics, viper.combat, 48)).toBe(true);
    expect(viper.combat.invulnTimer).toBeGreaterThan(0);
    expect(activateSignatureAbility("phase_dash", viper.physics, viper.combat, 48)).toBe(false);

    const bruiser = makeActor("b", "bruiser");
    expect(activateSignatureAbility("shock_ram", bruiser.physics, bruiser.combat, 42)).toBe(true);
    expect(bruiser.combat.shockRamActive).toBe(true);

    const titan = makeActor("t", "titan");
    expect(activateSignatureAbility("fortress_mode", titan.physics, titan.combat, 36)).toBe(true);
    const dmg = applyDamage(titan.combat, 60, "autocannon", "v", 1.0);
    expect(dmg.applied).toBe(30); // 50% reduction while Fortress active
  });

  it("handles pickup collection, slot replacement, and exact 12s respawn", () => {
    const mgr = new PickupManager();
    const first = mgr.pickups[0];
    expect(first).toBeDefined();
    if (!first) return;

    const actor = makeActor("p", "bruiser", first.x, first.z);
    actor.combat.specialWeapon = "nano_repair"; // existing weapon gets replaced

    const picked = mgr.tryCollect(actor.physics, actor.combat);
    expect(picked?.id).toBe(first.id);
    expect(first.available).toBe(false);
    expect(actor.combat.specialWeapon).not.toBe("nano_repair");

    // Still unavailable at 11.5s
    mgr.step(11.5);
    expect(first.available).toBe(false);

    // Respawned at 12.0s
    mgr.step(0.6);
    expect(first.available).toBe(true);
  });
});
