import { describe, expect, it } from "vitest";
import {
  BASELINE_GARAGE_LIGHTING,
  HERO_ARENA_LIGHTING,
  HERO_GARAGE_LIGHTING
} from "../../apps/web/src/rendering/HeroLighting.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 3 — Biome Hero Lighting & Stable CSM (LEVEL 3)", () => {
  it("drops flat ambient far below baseline and tilts hero suns low across all 4 arenas", () => {
    for (const arenaId of ["foundry_pit", "neon_district", "dust_devil", "frostbite"] as const) {
      const p = HERO_ARENA_LIGHTING[arenaId];
      // Low flat ambient so PMREM envAtlas fills shadows authentically
      expect(Math.max(...p.ambientRgb)).toBeLessThan(0.11);
      // Dramatic low sun/moon elevation (15..30 deg)
      expect(p.sunAngles[0]).toBeGreaterThanOrEqual(15);
      expect(p.sunAngles[0]).toBeLessThanOrEqual(30);
      // Strong key light + warm/cool complementary rim contrast
      expect(p.sunIntensity).toBeGreaterThan(p.rimIntensity);
      expect(p.cascadeDistribution).toBeGreaterThanOrEqual(0.7);
      expect(p.fogDensity).toBeGreaterThan(0.002);
    }
  });

  it("gives Garage stronger key/rim contrast and lower flat ambient than baseline", () => {
    expect(HERO_GARAGE_LIGHTING.ambientRgb[0]).toBeLessThan(BASELINE_GARAGE_LIGHTING.ambientRgb[0]);
    expect(HERO_GARAGE_LIGHTING.sunIntensity).toBeGreaterThan(BASELINE_GARAGE_LIGHTING.sunIntensity);
    expect(HERO_GARAGE_LIGHTING.sunAngles[0]).toBeLessThan(BASELINE_GARAGE_LIGHTING.sunAngles[0]);
  });

  it("enables LEVEL 3 by default on plain URL while honoring ?level=2 and ?on=3", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(3);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 3)).toBe(true);

    const lvl2 = parseVisualFeaturesFromSearch("?level=2");
    expect(isVisualFeatureEnabled(lvl2, 2)).toBe(true);
    expect(isVisualFeatureEnabled(lvl2, 3)).toBe(false);

    const only3 = parseVisualFeaturesFromSearch("?on=3");
    expect(isVisualFeatureEnabled(only3, 1)).toBe(false);
    expect(isVisualFeatureEnabled(only3, 2)).toBe(false);
    expect(isVisualFeatureEnabled(only3, 3)).toBe(true);
  });
});
