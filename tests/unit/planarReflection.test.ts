import { describe, expect, it } from "vitest";
import { getPlanarReflectionConfig } from "../../apps/web/src/rendering/PlanarReflection.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 5 — Planar Reflections (LEVEL 5)", () => {
  it("configures distinct physical reflection profiles across all 4 arenas and Garage", () => {
    const neon = getPlanarReflectionConfig("neon_district");
    const foundry = getPlanarReflectionConfig("foundry_pit");
    const frost = getPlanarReflectionConfig("frostbite");
    const dust = getPlanarReflectionConfig("dust_devil");
    const garage = getPlanarReflectionConfig("garage");

    // Rain-slick Neon District reflects strongest; dry Dust Devil stays subtle
    expect(neon.baseStrength).toBeGreaterThan(foundry.baseStrength);
    expect(foundry.baseStrength).toBeGreaterThan(dust.baseStrength);
    expect(frost.mode).toBe("ice");
    expect(garage.mode).toBe("showroom");
    expect(garage.maxRadius).toBeLessThan(neon.maxRadius);
  });

  it("enables LEVEL 5 by default on plain URL while honoring ?level=4 and ?on=5", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(5);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 5)).toBe(true);

    const lvl4 = parseVisualFeaturesFromSearch("?level=4");
    expect(isVisualFeatureEnabled(lvl4, 4)).toBe(true);
    expect(isVisualFeatureEnabled(lvl4, 5)).toBe(false);

    const only5 = parseVisualFeaturesFromSearch("?on=5");
    expect(isVisualFeatureEnabled(only5, 4)).toBe(false);
    expect(isVisualFeatureEnabled(only5, 5)).toBe(true);
  });
});
