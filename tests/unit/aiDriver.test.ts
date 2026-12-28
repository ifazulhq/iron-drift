import { describe, expect, it } from "vitest";
import {
  computeAiInput,
  createCombatState,
  createVehicleState,
  getVehicleConfig,
  type AiActorSnapshot
} from "../../packages/shared/src/index.js";

function makeActor(
  id: string,
  vehicleId: "viper" | "bruiser" | "titan",
  x: number,
  y: number,
  z: number,
  yaw: number,
  team: "none" | "alpha" | "bravo" = "none"
): AiActorSnapshot {
  const config = getVehicleConfig(vehicleId);
  return {
    id,
    team,
    config,
    physics: createVehicleState(id, config, x, y, z, yaw),
    combat: createCombatState(id, config.maxHp),
    collisionRadius: config.dimensions.collisionRadius
  };
}

describe("Shared AiDriver (packages/shared)", () => {
  it("produces bounded inputs and fires primary/special weapons at an enemy ahead", () => {
    const bot = makeActor("bot-1", "bruiser", 0, 0, 20, 0, "none"); // yaw=0 faces -Z
    bot.combat.specialWeapon = "homing_rocket";
    const enemy = makeActor("player", "viper", 0, 0, -10, Math.PI, "none");

    const decision = computeAiInput({
      actor: bot,
      allActors: [bot, enemy],
      pickups: [],
      furnaceActive: false,
      furnaceWarning: false,
      mode: "ffa",
      arenaId: "foundry_pit",
      simTime: 2.0,
      difficulty: "normal"
    });

    expect(decision.input.throttle).toBeGreaterThanOrEqual(0);
    expect(decision.input.throttle).toBeLessThanOrEqual(1);
    expect(decision.input.brake).toBeGreaterThanOrEqual(0);
    expect(decision.input.brake).toBeLessThanOrEqual(1);
    expect(decision.input.steer).toBeGreaterThanOrEqual(-1);
    expect(decision.input.steer).toBeLessThanOrEqual(1);
    expect(decision.firePrimary).toBe(true);
    expect(decision.fireSpecial).toBe(true);
  });

  it("respects team allegiance in TDM and does not shoot teammates", () => {
    const bot = makeActor("bot-alpha", "viper", 0, 0, 20, 0, "alpha");
    bot.combat.specialWeapon = "homing_rocket";
    const ally = makeActor("ally-alpha", "titan", 0, 0, -5, 0, "alpha");

    const decision = computeAiInput({
      actor: bot,
      allActors: [bot, ally],
      pickups: [],
      furnaceActive: false,
      furnaceWarning: false,
      mode: "tdm",
      arenaId: "foundry_pit",
      simTime: 1.0
    });

    expect(decision.firePrimary).toBe(false);
    expect(decision.fireSpecial).toBe(false);
  });

  it("evacuates away from the active central furnace and uses nano_repair when damaged", () => {
    const bot = makeActor("bot-flee", "bruiser", 0, 2.5, 4, 0, "none");
    bot.combat.hp = 40;
    bot.combat.specialWeapon = "nano_repair";
    bot.physics.boost = 80;

    const decision = computeAiInput({
      actor: bot,
      allActors: [bot],
      pickups: [],
      furnaceActive: true,
      furnaceWarning: false,
      mode: "ffa",
      arenaId: "foundry_pit",
      simTime: 5.0
    });

    expect(decision.input.boost).toBe(true);
    expect(decision.fireSpecial).toBe(true);
  });

  it("steers inward away from the octagon perimeter wall when close", () => {
    // Facing north toward north wall (z = -70) near z = -64, steer should turn away cleanly
    const bot = makeActor("bot-wall", "viper", 10, 0, -64, 0, "none");
    const decision = computeAiInput({
      actor: bot,
      allActors: [bot],
      pickups: [],
      furnaceActive: false,
      furnaceWarning: false,
      mode: "ffa",
      arenaId: "foundry_pit",
      simTime: 3.0
    });

    expect(Math.abs(decision.input.steer)).toBeGreaterThan(0.5);
  });

  it("returns neutral zeroed decision when destroyed", () => {
    const bot = makeActor("bot-dead", "titan", 0, 0, 0, 0, "none");
    bot.combat.alive = false;

    const decision = computeAiInput({
      actor: bot,
      allActors: [bot],
      pickups: [],
      furnaceActive: true,
      furnaceWarning: false,
      mode: "ffa",
      arenaId: "foundry_pit",
      simTime: 1.0
    });

    expect(decision.input.throttle).toBe(0);
    expect(decision.firePrimary).toBe(false);
    expect(decision.fireSpecial).toBe(false);
    expect(decision.useAbility).toBe(false);
  });
});
