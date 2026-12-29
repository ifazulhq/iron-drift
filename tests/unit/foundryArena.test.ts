import { describe, expect, it } from "vitest";
import {
  ARENA_CONSTANTS,
  BoostPadTracker,
  FOUNDRY_PIT_LAYOUT,
  FurnaceStateMachine,
  createVehicleState,
  getArenaHazardConfig,
  getVehicleConfig,
  isInsideFoundryArena,
  resolveFoundryCollisions,
  resolveOctagonArenaBounds,
  sampleFoundryElevation,
  selectFarthestSafeSpawn
} from "../../packages/shared/src/index.js";

describe("Phase 2 — The Foundry Pit Arena", () => {
  it("matches exact 140m x 140m octagonal dimensions and central 30m platform specs", () => {
    expect(FOUNDRY_PIT_LAYOUT.apothem).toBe(70);
    expect(FOUNDRY_PIT_LAYOUT.apothem * 2).toBe(ARENA_CONSTANTS.SIZE_METERS);
    expect(FOUNDRY_PIT_LAYOUT.wallHeight).toBe(8);
    expect(FOUNDRY_PIT_LAYOUT.walls.length).toBe(8);
    expect(FOUNDRY_PIT_LAYOUT.platformHalfSize * 2).toBe(30);
    expect(FOUNDRY_PIT_LAYOUT.platformHeight).toBe(2.5);
    expect(FOUNDRY_PIT_LAYOUT.ramps.length).toBe(4);
    expect(FOUNDRY_PIT_LAYOUT.bunkerObstacles.length).toBe(8); // 4 L-shaped bunkers × 2 arms
    expect(FOUNDRY_PIT_LAYOUT.boostPads.length).toBe(2);
    expect(FOUNDRY_PIT_LAYOUT.spawnPoints.length).toBe(6);
  });

  it("samples smooth elevation on all 4 ramps and 2.5m on the central platform", () => {
    expect(sampleFoundryElevation(0, 0)).toBe(2.5);
    expect(sampleFoundryElevation(14, -14)).toBe(2.5);
    expect(sampleFoundryElevation(40, 40)).toBe(0);

    // Midpoints of each ramp must be exactly half elevation (1.25m)
    expect(sampleFoundryElevation(0, -21)).toBeCloseTo(1.25, 4); // North ramp
    expect(sampleFoundryElevation(0, 21)).toBeCloseTo(1.25, 4);  // South ramp
    expect(sampleFoundryElevation(-21, 0)).toBeCloseTo(1.25, 4); // West ramp
    expect(sampleFoundryElevation(21, 0)).toBeCloseTo(1.25, 4);  // East ramp

    // Outer base of ramp is 0m, inner lip meets platform at 2.5m
    expect(sampleFoundryElevation(0, -27)).toBeCloseTo(0, 4);
    expect(sampleFoundryElevation(0, -15)).toBeCloseTo(2.5, 4);
  });

  it("prevents vehicles from escaping through flat or diagonal octagonal walls", () => {
    const cfg = getVehicleConfig("bruiser");
    const r = cfg.dimensions.collisionRadius;

    // Straight north wall breach
    const north = createVehicleState("n", cfg, 0, 0, -90);
    north.vz = -30;
    const hitN = resolveOctagonArenaBounds(north, r, 1.0);
    expect(hitN).not.toBeNull();
    expect(north.z).toBeGreaterThanOrEqual(-70 + r - 0.001);
    expect(isInsideFoundryArena(north.x, north.z, r - 0.01)).toBe(true);

    // Diagonal NE corner breach (x=65, z=-65 => dot = 130/sqrt(2) ≈ 91.9m > 70m)
    const ne = createVehicleState("ne", cfg, 65, 0, -65);
    ne.vx = 20;
    ne.vz = -20;
    const hitNE = resolveOctagonArenaBounds(ne, r, 1.0);
    expect(hitNE).not.toBeNull();
    expect(isInsideFoundryArena(ne.x, ne.z, r - 0.01)).toBe(true);
  });

  it("collides with L-shaped pillar bunkers and platform retaining curbs", () => {
    const cfg = getVehicleConfig("viper");
    const r = cfg.dimensions.collisionRadius;

    // Drive into NW bunker horizontal arm (-41..-27, -38..-34.5)
    const bunkerTest = createVehicleState("b", cfg, -34, 0, -36);
    bunkerTest.vz = 15;
    const bHit = resolveFoundryCollisions(bunkerTest, r, 1.0, 1 / 60);
    expect(bHit).not.toBeNull();
    expect(bunkerTest.z < -38 || bunkerTest.z > -34.5).toBe(true);

    // Ground vehicle hitting platform corner curb (not a ramp opening) is blocked
    const curbTest = createVehicleState("c", cfg, -11, 0, -15.5);
    curbTest.vz = 10;
    const cHit = resolveFoundryCollisions(curbTest, r, 1.5, 1 / 60);
    expect(cHit).not.toBeNull();
  });

  it("activates east and west boost pads and enforces cooldown", () => {
    const cfg = getVehicleConfig("bruiser");
    const tracker = new BoostPadTracker();
    const state = createVehicleState("p", cfg, -46, 0, 0, 0);
    state.boost = 20;
    state.vz = -15;

    const first = tracker.tryActivate(state, cfg.boostSpeed, 1.0);
    expect(first?.id).toBe("boost-west");
    expect(state.boost).toBeGreaterThan(50);
    expect(state.speed).toBeGreaterThan(15);

    // Immediate re-trigger within cooldown returns null
    const repeat = tracker.tryActivate(state, cfg.boostSpeed, 1.3);
    expect(repeat).toBeNull();

    // After 1.5s cooldown expires, triggers again
    const after = tracker.tryActivate(state, cfg.boostSpeed, 3.0);
    expect(after?.id).toBe("boost-west");
  });

  it("runs exact 45s furnace cycle (31s idle -> 4s warning -> 10s active @ 30 DPS)", () => {
    const furnace = new FurnaceStateMachine();
    const cfg = getVehicleConfig("titan");
    const onPit = createVehicleState("t", cfg, 0, 2.5, 0);
    const offPit = createVehicleState("o", cfg, 25, 0, 0);

    expect(furnace.getStatus().phase).toBe("IDLE");
    expect(furnace.computeDamage(onPit, 1.0)).toBe(0);

    // Advance 31s -> WARNING begins
    furnace.update(31);
    expect(furnace.getStatus().phase).toBe("WARNING");
    expect(furnace.computeDamage(onPit, 1.0)).toBe(0);

    // Advance 4s (total 35s) -> ACTIVE begins (30 DPS)
    furnace.update(4);
    expect(furnace.getStatus().phase).toBe("ACTIVE");
    expect(furnace.computeDamage(onPit, 1.0)).toBeCloseTo(30, 4);
    expect(furnace.computeDamage(offPit, 1.0)).toBe(0);

    // Advance 10s (total 45s) -> wraps back to IDLE
    furnace.update(10);
    expect(furnace.getStatus().phase).toBe("IDLE");
  });

  it("validates all 6 spawn points and 8 pickup pads inside arena & clear of bunkers", () => {
    const cfg = getVehicleConfig("titan");
    const r = cfg.dimensions.collisionRadius;

    for (const sp of FOUNDRY_PIT_LAYOUT.spawnPoints) {
      expect(isInsideFoundryArena(sp.x, sp.z, r + 2)).toBe(true);
      const test = createVehicleState(sp.id, cfg, sp.x, sp.y, sp.z, sp.yaw);
      const origX = test.x;
      const origZ = test.z;
      const hit = resolveFoundryCollisions(test, r, 0, 1 / 60);
      expect(hit).toBeNull();
      expect(test.x).toBe(origX);
      expect(test.z).toBe(origZ);
    }

    for (const pk of FOUNDRY_PIT_LAYOUT.pickupLocations) {
      expect(isInsideFoundryArena(pk.x, pk.z, 3)).toBe(true);
    }

    // Spawn selector picks a spawn farthest from enemy clustered near spawn-1 (0, 52)
    const safest = selectFarthestSafeSpawn([{ x: 0, z: 50 }]);
    expect(safest.z).toBeLessThan(0); // North side
  });

  it("collides cleanly with every prop obstacle (barriers, drums, posts, floodlights, ramp rails, biome boulders)", () => {
    const cfg = getVehicleConfig("viper");
    const r = cfg.dimensions.collisionRadius;

    expect(FOUNDRY_PIT_LAYOUT.jerseyBarriers.length).toBe(8);
    expect(FOUNDRY_PIT_LAYOUT.drumProps.length).toBe(18);
    expect(FOUNDRY_PIT_LAYOUT.beaconPosts.length).toBe(4);
    expect(FOUNDRY_PIT_LAYOUT.floodlights.length).toBe(4);
    expect(FOUNDRY_PIT_LAYOUT.rampGuardrails.length).toBe(8);
    expect(FOUNDRY_PIT_LAYOUT.propObstacles.length).toBe(42);
    expect(FOUNDRY_PIT_LAYOUT.inArenaBoulders.length).toBe(4);

    // Jersey barrier (jersey-0 at -22, -66.5)
    const barrierCar = createVehicleState("jb", cfg, -22, 0, -65.2);
    barrierCar.vz = -18;
    expect(resolveFoundryCollisions(barrierCar, r, 1.0, 1 / 60, "foundry_pit")).not.toBeNull();

    // Oil drum cluster (drum-a-0 at -43.5, -36)
    const drumCar = createVehicleState("dr", cfg, -43.5, 0, -35.2);
    drumCar.vz = -12;
    expect(resolveFoundryCollisions(drumCar, r, 1.0, 1 / 60, "foundry_pit")).not.toBeNull();

    // Central deck corner beacon post (beacon-post-0 at -13.8, -13.8, y=2.5)
    const postCar = createVehicleState("bp", cfg, -13.8, 2.5, -13.0);
    postCar.vz = -10;
    expect(resolveFoundryCollisions(postCar, r, 1.0, 1 / 60, "foundry_pit")).not.toBeNull();

    // Tripod floodlight on central deck (floodlight-0 at -12.6, -12.6, y=2.5)
    const floodCar = createVehicleState("fl", cfg, -12.6, 2.5, -11.7);
    floodCar.vz = -10;
    expect(resolveFoundryCollisions(floodCar, r, 1.0, 1 / 60, "foundry_pit")).not.toBeNull();

    // Ramp side guardrail (ramp-n-rail-l at x=-5.5, z=-21, y=1.25)
    const railCar = createVehicleState("rg", cfg, -4.8, 1.25, -21);
    railCar.vx = -14;
    expect(resolveFoundryCollisions(railCar, r, 1.0, 1 / 60, "foundry_pit")).not.toBeNull();

    // Verify all in-arena boulders and physical props sit strictly inside the octagon
    for (const b of FOUNDRY_PIT_LAYOUT.inArenaBoulders) {
      expect(isInsideFoundryArena(b.x, b.z, 5)).toBe(true);
    }
    for (const b of FOUNDRY_PIT_LAYOUT.jerseyBarriers) {
      expect(isInsideFoundryArena(b.x, b.z, 1)).toBe(true);
    }
    for (const d of FOUNDRY_PIT_LAYOUT.drumProps) {
      expect(isInsideFoundryArena(d.x, d.z, 1)).toBe(true);
    }

    // Biome-specific canyon/glacial boulders collide in dust_devil & frostbite, not foundry_pit/neon_district
    const dustBoulderCar = createVehicleState("bd", cfg, -53, 0, -23.6);
    dustBoulderCar.vz = -15;
    const dustHit = resolveFoundryCollisions(dustBoulderCar, r, 1.0, 1 / 60, "dust_devil");
    expect(dustHit?.entityB).toBe("boulder-0");

    const frostBoulderCar = createVehicleState("bf", cfg, -53, 0, -23.6);
    frostBoulderCar.vz = -15;
    const frostHit = resolveFoundryCollisions(frostBoulderCar, r, 1.0, 1 / 60, "frostbite");
    expect(frostHit?.entityB).toBe("boulder-0");

    const foundryClearCar = createVehicleState("bc", cfg, -53, 0, -23.6);
    foundryClearCar.vz = -15;
    expect(resolveFoundryCollisions(foundryClearCar, r, 1.0, 1 / 60, "foundry_pit")).toBeNull();
  });

  it("supports distinct per-arena hazard cycles and DPS from ARENA_CONFIGS", () => {
    const cfg = getVehicleConfig("titan");
    const onDeck = createVehicleState("t", cfg, 0, 2.5, 0);

    const neon = new FurnaceStateMachine(getArenaHazardConfig("neon_district"));
    neon.update(30); // 38 - 8 = 30s -> ACTIVE
    expect(neon.getStatus().phase).toBe("ACTIVE");
    expect(neon.computeDamage(onDeck, 1.0)).toBeCloseTo(24, 4);

    const dust = new FurnaceStateMachine(getArenaHazardConfig("dust_devil"));
    dust.update(31); // 42 - 11 = 31s -> ACTIVE
    expect(dust.getStatus().phase).toBe("ACTIVE");
    expect(dust.computeDamage(onDeck, 1.0)).toBeCloseTo(20, 4);

    const frost = new FurnaceStateMachine(getArenaHazardConfig("frostbite"));
    frost.update(31); // 40 - 9 = 31s -> ACTIVE
    expect(frost.getStatus().phase).toBe("ACTIVE");
    expect(frost.computeDamage(onDeck, 1.0)).toBeCloseTo(26, 4);
  });
});
