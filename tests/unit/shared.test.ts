import { describe, expect, it } from "vitest";
import {
  ARENA_CONSTANTS,
  GAME_IDENTITY,
  LAUNCH_VEHICLE_IDS,
  MATCH_CONSTANTS,
  NETWORK_CONSTANTS,
  PHYSICS_CONSTANTS,
  VEHICLE_IDS,
  getVehicleConfig
} from "../../packages/shared/src/index.js";

describe("shared package foundation", () => {
  it("exposes product identity constants", () => {
    expect(GAME_IDENTITY.NAME).toBe("IRON DRIFT");
    expect(GAME_IDENTITY.TAGLINE).toBe("SURVIVE. DESTROY. DOMINATE.");
    expect(GAME_IDENTITY.ARENA_NAME).toBe("THE FOUNDRY PIT");
  });

  it("defines exact launch vehicle base stats", () => {
    expect(LAUNCH_VEHICLE_IDS).toEqual(["viper", "bruiser", "titan"]);
    expect(VEHICLE_IDS).toHaveLength(7);

    const viper = getVehicleConfig("viper");
    expect(viper.maxHp).toBe(100);
    expect(viper.topSpeed).toBe(34);
    expect(viper.boostSpeed).toBe(48);
    expect(viper.turnRate).toBe(2.8);
    expect(viper.ramMultiplier).toBe(0.8);
    expect(viper.signatureAbility).toBe("phase_dash");

    const bruiser = getVehicleConfig("bruiser");
    expect(bruiser.maxHp).toBe(140);
    expect(bruiser.topSpeed).toBe(29);
    expect(bruiser.boostSpeed).toBe(42);
    expect(bruiser.turnRate).toBe(2.3);
    expect(bruiser.ramMultiplier).toBe(1.1);
    expect(bruiser.signatureAbility).toBe("shock_ram");

    const titan = getVehicleConfig("titan");
    expect(titan.maxHp).toBe(200);
    expect(titan.topSpeed).toBe(24);
    expect(titan.boostSpeed).toBe(36);
    expect(titan.turnRate).toBe(1.8);
    expect(titan.ramMultiplier).toBe(1.5);
    expect(titan.signatureAbility).toBe("fortress_mode");
  });

  it("defines authoritative match, network, physics, and arena constants", () => {
    expect(MATCH_CONSTANTS.MAX_PLAYERS).toBe(6);
    expect(MATCH_CONSTANTS.ACTIVE_DURATION_SECONDS).toBe(180);
    expect(MATCH_CONSTANTS.OVERTIME_DURATION_SECONDS).toBe(30);

    expect(NETWORK_CONSTANTS.SIMULATION_HZ).toBe(30);
    expect(NETWORK_CONSTANTS.STATE_SYNC_HZ).toBe(20);
    expect(NETWORK_CONSTANTS.INTERPOLATION_BUFFER_MS).toBe(100);

    expect(PHYSICS_CONSTANTS.LATERAL_FRICTION).toBe(6.0);
    expect(PHYSICS_CONSTANTS.DRIFT_LATERAL_FRICTION).toBe(1.4);
    expect(PHYSICS_CONSTANTS.BOOST_MAX).toBe(100);
    expect(PHYSICS_CONSTANTS.RAM_MIN_CLOSING_SPEED).toBe(12);

    expect(ARENA_CONSTANTS.SIZE_METERS).toBe(140);
    expect(ARENA_CONSTANTS.FURNACE_CYCLE_SECONDS).toBe(45);
    expect(ARENA_CONSTANTS.PICKUP_RESPAWN_SECONDS).toBe(12);
  });
});
