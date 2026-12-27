import { describe, expect, it } from "vitest";
import { getSpecialtyShaderConfig } from "../../apps/web/src/rendering/SpecialtyShaders.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 8 — SSS Banners, Caustics & Fresnel Rim (LEVEL 8)", () => {
  it("enables refractive caustics only in flooded Neon District puddles and Frostbite ice", () => {
    expect(getSpecialtyShaderConfig("neon_district").causticsStrength).toBeGreaterThan(0.4);
    expect(getSpecialtyShaderConfig("frostbite").causticsStrength).toBeGreaterThan(0.4);
    expect(getSpecialtyShaderConfig("dust_devil").causticsStrength).toBe(0);
    expect(getSpecialtyShaderConfig("foundry_pit").causticsStrength).toBe(0);
    expect(getSpecialtyShaderConfig("garage").bannerCount).toBe(0);
  });

  it("enables Fresnel rim profiles across all 4 arenas and Garage", () => {
    for (const kind of [
      "foundry_pit",
      "neon_district",
      "dust_devil",
      "frostbite",
      "garage"
    ] as const) {
      const cfg = getSpecialtyShaderConfig(kind);
      expect(cfg.rimIntensity).toBeGreaterThan(0.4);
      expect(cfg.rimPower).toBeGreaterThanOrEqual(3.0);
    }
  });

  it("enables LEVEL 8 by default on plain URL while honoring ?level=7 and ?on=8", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(8);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 8)).toBe(true);

    const lvl7 = parseVisualFeaturesFromSearch("?level=7");
    expect(isVisualFeatureEnabled(lvl7, 7)).toBe(true);
    expect(isVisualFeatureEnabled(lvl7, 8)).toBe(false);

    const only8 = parseVisualFeaturesFromSearch("?on=8");
    expect(isVisualFeatureEnabled(only8, 7)).toBe(false);
    expect(isVisualFeatureEnabled(only8, 8)).toBe(true);
  });
});
