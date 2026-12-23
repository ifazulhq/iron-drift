import { describe, expect, it } from "vitest";
import {
  ARENA_CONFIGS,
  ARENA_IDS,
  CoreControlTracker,
  DynamicEventController,
  GAME_MODES,
  LIMITED_TIME_EVENTS,
  MODE_RULESETS,
  MatchLifecycleController,
  MatchReplayRecorder,
  PLAYER_TITLES,
  SPECIAL_WEAPON_IDS,
  VEHICLE_IDS,
  WeaponSystem,
  activateSignatureAbility,
  applyDamage,
  createCombatState,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  extractReplayHighlights,
  getVehicleConfig,
  resolveMovingObstacleCollisions,
  sampleReplayPoses,
  sanitizeLoadout,
  stepVehicleSimulation,
  validateArenaId,
  validateGameMode,
  validateVehicleId
} from "../../packages/shared/src/index.js";

describe("Phase 11 — Content Expansion (Vehicles, Arenas, Weapons, Modes, Events, Replays, Seasonal)", () => {
  it("exposes all 7 vehicles with valid balanced stats and working expansion abilities", () => {
    expect(VEHICLE_IDS).toEqual([
      "viper",
      "bruiser",
      "titan",
      "raptor",
      "phantom",
      "havoc",
      "warden"
    ]);

    for (const id of VEHICLE_IDS) {
      expect(validateVehicleId(id)).toBe(id);
      const cfg = getVehicleConfig(id);
      expect(cfg.maxHp).toBeGreaterThanOrEqual(100);
      expect(cfg.topSpeed).toBeGreaterThanOrEqual(24);
      expect(cfg.boostSpeed).toBeGreaterThan(cfg.topSpeed);

      const phys = createVehicleState(id, cfg, 0, 0, 0, 0);
      const combat = createCombatState(id, cfg.maxHp);
      expect(activateSignatureAbility(cfg.signatureAbility, phys, combat, cfg.boostSpeed)).toBe(true);
    }
  });

  it("defines 4 arenas and deterministic dynamic events with hazards and modifiers", () => {
    expect(ARENA_IDS).toEqual(["foundry_pit", "neon_district", "dust_devil", "frostbite"]);
    expect(validateArenaId("frostbite")).toBe("frostbite");
    expect(validateArenaId("unknown_map")).toBe("foundry_pit");
    expect(ARENA_CONFIGS.frostbite.baseGripMultiplier).toBeLessThan(
      ARENA_CONFIGS.foundry_pit.baseGripMultiplier
    );

    const events = new DynamicEventController("frostbite");
    const idle = events.step(1);
    expect(idle.movingObstacles).toHaveLength(2);
    expect(idle.eventType).toBe("none");

    const active = events.step(27);
    expect(active.eventType).toBe("cryo_slick");
    expect(active.hazardZones).toHaveLength(1);
    expect(active.gripMultiplier).toBeLessThan(ARENA_CONFIGS.frostbite.baseGripMultiplier);
  });

  it("executes all 4 expansion weapons (Tesla Arc, Aegis Shield, Orbital Strike, Gravity Pulse)", () => {
    expect(SPECIAL_WEAPON_IDS).toHaveLength(8);
    const ws = new WeaponSystem();
    const attackerCfg = getVehicleConfig("warden");
    const targetCfg = getVehicleConfig("bruiser");
    const attacker = {
      id: "atk",
      physics: createVehicleState("atk", attackerCfg, 0, 0, 0, 0),
      combat: createCombatState("atk", attackerCfg.maxHp),
      collisionRadius: attackerCfg.dimensions.collisionRadius
    };
    const enemy = {
      id: "enm",
      physics: createVehicleState("enm", targetCfg, 0, 0, -10, 0),
      combat: createCombatState("enm", targetCfg.maxHp),
      collisionRadius: targetCfg.dimensions.collisionRadius
    };

    // Tesla Arc
    attacker.combat.specialWeapon = "tesla_arc";
    attacker.combat.specialCooldown = 0;
    const tesla = ws.fireSpecial(attacker, [attacker, enemy], 1);
    expect(tesla.activated).toBe(true);
    expect(tesla.hits[0]?.damage).toBe(26);

    // Aegis Shield absorbs damage before HP
    attacker.combat.specialWeapon = "aegis_shield";
    attacker.combat.specialCooldown = 0;
    ws.fireSpecial(attacker, [attacker, enemy], 2);
    expect(attacker.combat.shieldHp).toBe(80);
    const dmgRes = applyDamage(attacker.combat, 50, "ram", "enm", 2.5);
    expect(dmgRes.applied).toBe(0);
    expect(attacker.combat.shieldHp).toBe(30);

    // Orbital Strike hits locked forward target
    attacker.combat.specialWeapon = "orbital_strike";
    attacker.combat.specialCooldown = 0;
    const orbital = ws.fireSpecial(attacker, [attacker, enemy], 3);
    expect(orbital.activated).toBe(true);
    expect(orbital.hits[0]?.damage).toBe(70);

    // Gravity Pulse pulls nearby enemy inward
    attacker.combat.specialWeapon = "gravity_pulse";
    attacker.combat.specialCooldown = 0;
    const grav = ws.fireSpecial(attacker, [attacker, enemy], 4);
    expect(grav.activated).toBe(true);
    expect(enemy.physics.vz).toBeGreaterThan(0);
  });

  it("enforces Core Control, Last Car Standing, and Chaos Rush rulesets", () => {
    expect(GAME_MODES).toContain("core_control");
    expect(GAME_MODES).toContain("last_car_standing");
    expect(GAME_MODES).toContain("chaos_rush");
    expect(validateGameMode("chaos_rush")).toBe("chaos_rush");
    expect(MODE_RULESETS.chaos_rush.pickupRespawnSec).toBe(6);

    const lcs = new MatchLifecycleController("last_car_standing");
    lcs.transitionTo("COUNTDOWN");
    lcs.transitionTo("ACTIVE");
    expect(lcs.respawnsAllowed).toBe(false);
    const stepRes = lcs.step(1, [
      { sessionId: "a", displayName: "A", vehicleId: "viper", team: "none", score: 100, kills: 1, deaths: 0, assists: 0, damageDealt: 100, alive: true, hp: 90 },
      { sessionId: "b", displayName: "B", vehicleId: "titan", team: "none", score: 0, kills: 0, deaths: 1, assists: 0, damageDealt: 20, alive: false, hp: 0 }
    ]);
    expect(stepRes.transitioned).toBe(true);
    expect(stepRes.to).toBe("RESULTS");

    const core = new CoreControlTracker();
    const s = core.step(5, [{ x: 0, z: 0, alive: true, team: "alpha" }]);
    expect(s.alphaScore).toBe(50);
    expect(s.ownerTeam).toBe("alpha");
    expect(s.contested).toBe(false);
    const contested = core.step(5, [
      { x: 0, z: 0, alive: true, team: "alpha" },
      { x: 2, z: 2, alive: true, team: "bravo" }
    ]);
    expect(contested.contested).toBe(true);
    expect(contested.alphaScore).toBe(50);
  });

  it("records compact match replays, interpolates poses, extracts highlights, and defines seasonal events/titles", () => {
    const rec = new MatchReplayRecorder();
    rec.start("m-1", "chaos_rush", "neon_district");
    rec.sampleKeyframe(0, [{ id: "p1", x: 0, y: 0, z: 0, yaw: 0, alive: true }]);
    rec.sampleKeyframe(2, [{ id: "p1", x: 10, y: 0, z: -20, yaw: 1, alive: true }]);
    rec.recordEvent({ timeSec: 1.5, kind: "elimination", actorId: "p1", targetId: "p2", label: "P1 → P2", x: 5, y: 0, z: -10 });

    const replay = rec.build(10);
    const mid = sampleReplayPoses(replay, 1);
    expect(mid[0]?.x).toBeCloseTo(5, 4);
    expect(mid[0]?.z).toBeCloseTo(-10, 4);

    const highlights = extractReplayHighlights(replay);
    expect(highlights).toHaveLength(1);
    expect(highlights[0]?.startSec).toBe(0);
    expect(highlights[0]?.endSec).toBe(4.5);

    expect(PLAYER_TITLES.length).toBeGreaterThanOrEqual(5);
    expect(LIMITED_TIME_EVENTS.length).toBeGreaterThanOrEqual(2);
  });

  it("preserves expansion vehicles and paints in sanitizeLoadout, collides with moving barriers, and applies env modifiers", () => {
    const loadout = sanitizeLoadout({ vehicleId: "phantom", paint: "neon_magenta" });
    expect(loadout.vehicleId).toBe("phantom");
    expect(loadout.paint).toBe("neon_magenta");

    const cfg = getVehicleConfig("phantom");
    const v = createVehicleState("p", cfg, 0, 0, -26, 0);
    const hit = resolveMovingObstacleCollisions(v, cfg.dimensions.collisionRadius, [
      { id: "barrier-north", x: 0, z: -26, halfWidth: 3.5, halfDepth: 1.4 }
    ]);
    expect(hit).toBe(true);

    const scratch = createSimulationScratch();
    const input = createEmptyInput();
    v.boost = 20;
    stepVehicleSimulation(v, input, cfg, 0.5, scratch, {
      gripMultiplier: 0.72,
      speedMultiplier: 1.12,
      boostRegenBonus: 18
    });
    expect(v.boost).toBeGreaterThan(20);
  });
});
