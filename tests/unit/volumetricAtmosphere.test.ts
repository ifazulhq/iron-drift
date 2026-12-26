import { describe, expect, it } from "vitest";
import { getVolumetricFogProfile } from "../../apps/web/src/rendering/VolumetricAtmosphere.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 7 — Volumetric Fog & Light Cones (LEVEL 7)", () => {
  it("caps forward-scattering anisotropy safely to prevent white solar blowout across all biomes", () => {
    for (const kind of [
      "foundry_pit",
      "neon_district",
      "dust_devil",
      "frostbite",
      "garage"
    ] as const) {
      const p = getVolumetricFogProfile(kind);
      expect(p.anisotropy).toBeGreaterThan(0.4);
      expect(p.anisotropy).toBeLessThanOrEqual(0.65);
      expect(p.density).toBeGreaterThan(0.004);
      expect(p.heightFalloff).toBeGreaterThan(0);
    }
    expect(getVolumetricFogProfile("garage").maxDistance).toBeLessThan(60);
  });

  it("enables LEVEL 7 by default on plain URL while honoring ?level=6 and ?on=7", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(7);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 7)).toBe(true);

    const lvl6 = parseVisualFeaturesFromSearch("?level=6");
    expect(isVisualFeatureEnabled(lvl6, 6)).toBe(true);
    expect(isVisualFeatureEnabled(lvl6, 7)).toBe(false);

    const only7 = parseVisualFeaturesFromSearch("?on=7");
    expect(isVisualFeatureEnabled(only7, 6)).toBe(false);
    expect(isVisualFeatureEnabled(only7, 7)).toBe(true);
  });
});
