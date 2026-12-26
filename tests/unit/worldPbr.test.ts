import { describe, expect, it } from "vitest";
import { resolveWorldPbrParams } from "../../apps/web/src/rendering/WorldPbrShaders.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 2 — World-Space PBR & Weathering (LEVEL 2)", () => {
  it("selects distinct biome micro-normal modes (sand ripples, snow sparkle, asphalt grit)", () => {
    expect(resolveWorldPbrParams({ kind: "floor", arenaId: "dust_devil" }).rippleMode).toBe(1);
    expect(resolveWorldPbrParams({ kind: "floor", arenaId: "frostbite" }).rippleMode).toBe(2);
    expect(resolveWorldPbrParams({ kind: "floor", arenaId: "foundry_pit" }).rippleMode).toBe(0);
    expect(resolveWorldPbrParams({ kind: "floor", arenaId: "neon_district" }).rippleMode).toBe(0);
  });

  it("applies oxidized rust contrast on metal and keeps vehicle paint swatch un-darkened", () => {
    const foundryMetal = resolveWorldPbrParams({ kind: "metal", arenaId: "foundry_pit" });
    expect(foundryMetal.rustStrength).toBeGreaterThan(0.25);

    const car = resolveWorldPbrParams({ kind: "vehiclePaint" });
    expect(car.albedoDarken).toBe(1.0);
    expect(car.grimeStrength).toBeGreaterThan(0.15);
  });

  it("enables LEVEL 2 by default on plain URL while honoring ?on= and ?level=1 switches", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(2);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 1)).toBe(true);
    expect(isVisualFeatureEnabled(plain, 2)).toBe(true);

    const lvl1 = parseVisualFeaturesFromSearch("?level=1");
    expect(isVisualFeatureEnabled(lvl1, 1)).toBe(true);
    expect(isVisualFeatureEnabled(lvl1, 2)).toBe(false);

    const only2 = parseVisualFeaturesFromSearch("?on=2");
    expect(isVisualFeatureEnabled(only2, 1)).toBe(false);
    expect(isVisualFeatureEnabled(only2, 2)).toBe(true);
  });
});
