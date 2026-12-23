import { describe, expect, it } from "vitest";
import {
  CollisionCooldownTracker,
  PHYSICS_CONSTANTS,
  VEHICLE_IDS,
  calculateRamDamage,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  getVehicleConfig,
  resolveArenaBounds,
  resolveStaticObstacle,
  resolveVehicleCollision,
  sanitizeVehicleInput,
  stepVehicleSimulation
} from "../../packages/shared/src/index.js";

const DT = 1 / 60;

function simulateSteps(
  state: ReturnType<typeof createVehicleState>,
  config: ReturnType<typeof getVehicleConfig>,
  inputPatch: Partial<ReturnType<typeof createEmptyInput>>,
  seconds: number
): void {
  const scratch = createSimulationScratch();
  const input = createEmptyInput();
  sanitizeVehicleInput(inputPatch, input);
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepVehicleSimulation(state, input, config, DT, scratch);
  }
}

describe("Phase 1 — Vehicle Physics & Driving", () => {
  it("enforces distinct top speeds and boost speeds across all three classes", () => {
    for (const id of VEHICLE_IDS) {
      const config = getVehicleConfig(id);

      // Accelerate under normal throttle
      const normal = createVehicleState("n", config);
      simulateSteps(normal, config, { throttle: 1 }, 6);
      expect(normal.speed).toBeGreaterThan(config.topSpeed * 0.94);
      expect(normal.speed).toBeLessThanOrEqual(config.topSpeed + 0.01);

      // Accelerate with full boost
      const boosted = createVehicleState("b", config);
      boosted.boost = 100;
      simulateSteps(boosted, config, { throttle: 1, boost: true }, 2.4);
      expect(boosted.speed).toBeGreaterThan(config.topSpeed);
      expect(boosted.speed).toBeLessThanOrEqual(config.boostSpeed + 0.01);
    }

    // Class hierarchy: Viper > Bruiser > Titan in top speed
    const viper = createVehicleState("v", getVehicleConfig("viper"));
    const bruiser = createVehicleState("b", getVehicleConfig("bruiser"));
    const titan = createVehicleState("t", getVehicleConfig("titan"));
    simulateSteps(viper, getVehicleConfig("viper"), { throttle: 1 }, 5);
    simulateSteps(bruiser, getVehicleConfig("bruiser"), { throttle: 1 }, 5);
    simulateSteps(titan, getVehicleConfig("titan"), { throttle: 1 }, 5);
    expect(viper.speed).toBeGreaterThan(bruiser.speed);
    expect(bruiser.speed).toBeGreaterThan(titan.speed);
  });

  it("brakes cleanly to a stop and transitions into reverse", () => {
    const config = getVehicleConfig("bruiser");
    const state = createVehicleState("player", config);
    simulateSteps(state, config, { throttle: 1 }, 2);
    expect(state.forwardSpeed).toBeGreaterThan(15);

    // Braking slows forward motion sharply
    const beforeBrake = state.forwardSpeed;
    simulateSteps(state, config, { brake: 1 }, 0.4);
    expect(state.forwardSpeed).toBeLessThan(beforeBrake * 0.6);

    // Continued brake reverses up to maxReverseSpeed
    simulateSteps(state, config, { brake: 1 }, 3.0);
    expect(state.forwardSpeed).toBeLessThan(-5);
    expect(state.forwardSpeed).toBeGreaterThanOrEqual(-config.handling.maxReverseSpeed - 0.01);
  });

  it("applies speed-sensitive steering and distinct turn rates", () => {
    const viperCfg = getVehicleConfig("viper");
    const titanCfg = getVehicleConfig("titan");

    // Stationary vehicle must not spin rapidly in place
    const stationary = createVehicleState("s", viperCfg);
    simulateSteps(stationary, viperCfg, { steer: 1 }, 0.5);
    expect(Math.abs(stationary.yaw)).toBeLessThan(0.01);

    // Moving Viper turns tighter than Titan
    const v = createVehicleState("v", viperCfg);
    const t = createVehicleState("t", titanCfg);
    v.vz = -18;
    t.vz = -18;
    simulateSteps(v, viperCfg, { throttle: 1, steer: 1 }, 0.6);
    simulateSteps(t, titanCfg, { throttle: 1, steer: 1 }, 0.6);
    expect(v.yaw).toBeGreaterThan(t.yaw);
  });

  it("reduces lateral friction during drift compared to normal grip", () => {
    const config = getVehicleConfig("viper");
    const grip = createVehicleState("g", config);
    const drift = createVehicleState("d", config);

    // Both start moving forward with identical sideways velocity
    grip.vz = -20;
    grip.vx = 10;
    drift.vz = -20;
    drift.vx = 10;
    drift.isDrifting = true;

    simulateSteps(grip, config, { throttle: 1, drift: false }, 0.25);
    simulateSteps(drift, config, { throttle: 1, drift: true, steer: 0.3 }, 0.25);

    // Normal grip (6.0) cancels lateral velocity much faster than drift (1.4)
    expect(Math.abs(grip.lateralSpeed)).toBeLessThan(Math.abs(drift.lateralSpeed));
  });

  it("activates drift boost generation only above 15 m/s and applies rear visual yaw", () => {
    const config = getVehicleConfig("viper");

    // Slow drift (10 m/s < 15 m/s threshold): no boost gained
    const slow = createVehicleState("slow", config);
    slow.vz = -10;
    slow.boost = 20;
    simulateSteps(slow, config, { throttle: 0.2, steer: 1, drift: true }, 0.5);
    expect(slow.boost).toBeCloseTo(20, 1);

    // Fast drift (> 15 m/s): gains ~25 boost/sec and leans rear visual yaw toward ±20°
    const fast = createVehicleState("fast", config);
    fast.vz = -24;
    fast.boost = 20;
    simulateSteps(fast, config, { throttle: 1, steer: 1, drift: true }, 1.0);
    expect(fast.isDrifting).toBe(true);
    expect(fast.boost).toBeGreaterThan(40);
    expect(fast.boost).toBeLessThanOrEqual(46.5);
    expect(fast.visualRearYawDeg).toBeGreaterThan(15);
    expect(fast.visualRearYawDeg).toBeLessThanOrEqual(PHYSICS_CONSTANTS.DRIFT_VISUAL_REAR_YAW_DEG + 0.01);
  });

  it("consumes boost at 35 units/s and shuts off at zero", () => {
    const config = getVehicleConfig("bruiser");
    const state = createVehicleState("p", config);
    state.boost = 70;
    state.vz = -15;

    simulateSteps(state, config, { throttle: 1, boost: true }, 1.0);
    expect(state.isBoosting).toBe(true);
    expect(state.boost).toBeCloseTo(35, 0);

    simulateSteps(state, config, { throttle: 1, boost: true }, 1.5);
    expect(state.boost).toBe(0);
    expect(state.isBoosting).toBe(false);
  });

  it("contains vehicles within arena bounds and resolves static obstacle overlap", () => {
    const config = getVehicleConfig("bruiser");
    const radius = config.dimensions.collisionRadius;
    const state = createVehicleState("p", config, 100, 0, -90);
    state.vx = 25;
    state.vz = -18;

    const boundEvt = resolveArenaBounds(state, radius, { halfWidth: 68, halfDepth: 68 }, 1.0);
    expect(boundEvt).not.toBeNull();
    expect(state.x).toBeLessThanOrEqual(68 - radius + 0.001);
    expect(state.z).toBeGreaterThanOrEqual(-68 + radius - 0.001);
    expect(state.vx).toBeLessThan(0); // reflected inward

    // Obstacle pushout (including interior edge case)
    const obs = { id: "b", minX: -5, maxX: 5, minY: 0, maxY: 6, minZ: -5, maxZ: 5 };
    state.x = 0;
    state.z = 4.2;
    state.vz = -10;
    const obsEvt = resolveStaticObstacle(state, radius, obs, 1.5);
    expect(obsEvt).not.toBeNull();
    expect(state.z).toBeGreaterThanOrEqual(5 + radius - 0.001);
    expect(state.vz).toBeGreaterThan(0);
  });

  it("resolves vehicle-to-vehicle knockback weighted by mass and enforces cooldowns", () => {
    const titanCfg = getVehicleConfig("titan");
    const viperCfg = getVehicleConfig("viper");

    const titan = createVehicleState("titan", titanCfg, -1.8, 0, 0);
    const viper = createVehicleState("viper", viperCfg, 1.8, 0, 0);
    titan.vx = 20;
    viper.vx = 0;

    const tracker = new CollisionCooldownTracker();
    const first = resolveVehicleCollision(titan, titanCfg, viper, viperCfg, 1.0, tracker);
    expect(first).not.toBeNull();
    expect(first?.closingSpeed).toBeCloseTo(20, 1);

    // Lighter Viper must gain larger magnitude velocity delta than heavy Titan
    const titanDelta = Math.abs(titan.vx - 20);
    const viperDelta = Math.abs(viper.vx - 0);
    expect(viperDelta).toBeGreaterThan(titanDelta);

    // Repeat contact within cooldown returns null event while still separating
    titan.x = -1.5;
    viper.x = 1.5;
    const repeat = resolveVehicleCollision(titan, titanCfg, viper, viperCfg, 1.1, tracker);
    expect(repeat).toBeNull();

    // After cooldown expires, event fires again
    titan.x = -1.5;
    viper.x = 1.5;
    const after = resolveVehicleCollision(titan, titanCfg, viper, viperCfg, 2.0, tracker);
    expect(after).not.toBeNull();
  });

  it("calculates ramming damage accurately from MASTER_SPEC formula", () => {
    expect(calculateRamDamage(11.9, 1.5)).toBe(0);
    expect(calculateRamDamage(20, 0.8)).toBeCloseTo((20 - 10) * 1.8 * 0.8, 4);
    expect(calculateRamDamage(20, 1.1)).toBeCloseTo((20 - 10) * 1.8 * 1.1, 4);
    expect(calculateRamDamage(20, 1.5)).toBeCloseTo((20 - 10) * 1.8 * 1.5, 4);
  });

  it("remains numerically stable over 10,000 fixed steps with zero NaN/Infinity", () => {
    const config = getVehicleConfig("viper");
    const state = createVehicleState("stress", config);
    const scratch = createSimulationScratch();
    const input = createEmptyInput();

    for (let i = 0; i < 10000; i++) {
      input.throttle = (i % 200) < 150 ? 1 : 0;
      input.brake = (i % 200) >= 150 ? 1 : 0;
      input.steer = Math.sin(i * 0.05);
      input.drift = (i % 90) < 40;
      input.boost = (i % 140) < 30;
      stepVehicleSimulation(state, input, config, DT, scratch);
      resolveArenaBounds(state, config.dimensions.collisionRadius, { halfWidth: 68, halfDepth: 68 }, i * DT);
    }

    expect(Number.isFinite(state.x)).toBe(true);
    expect(Number.isFinite(state.z)).toBe(true);
    expect(Number.isFinite(state.vx)).toBe(true);
    expect(Number.isFinite(state.vz)).toBe(true);
    expect(Number.isFinite(state.yaw)).toBe(true);
    expect(Number.isFinite(state.boost)).toBe(true);
    expect(state.boost).toBeGreaterThanOrEqual(0);
    expect(state.boost).toBeLessThanOrEqual(100);
  });

  it("sanitizes invalid/out-of-range inputs safely", () => {
    const out = createEmptyInput();
    sanitizeVehicleInput(
      {
        throttle: Number.NaN,
        brake: 99,
        steer: -5,
        drift: true,
        boost: false
      },
      out
    );
    expect(out.throttle).toBe(0);
    expect(out.brake).toBe(1);
    expect(out.steer).toBe(-1);
    expect(out.drift).toBe(true);
    expect(out.boost).toBe(false);
  });
});
