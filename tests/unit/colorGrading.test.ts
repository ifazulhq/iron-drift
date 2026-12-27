import { describe, expect, it } from "vitest";
import {
  getBiomeGradingProfile,
  resolveToneMappingForLevel
} from "../../apps/web/src/rendering/ColorGrading.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

// PlayCanvas 2.25.0 constants verified in node_modules/playcanvas/build/playcanvas.d.ts
const PC_TONEMAP_ACES2 = 4;
const PC_TONEMAP_AGX_PUNCHY = 8;

describe("Visual Pipeline Step 10 — Tone Mapping, Biome Grading & Lens Finish (LEVEL 10)", () => {
  it("resolves AgX Punchy at LEVEL 10, ACES2 below, and respects ?tonemap overrides", () => {
    expect(resolveToneMappingForLevel(false, "")).toEqual({
      mode: "aces2",
      value: PC_TONEMAP_ACES2
    });
    expect(resolveToneMappingForLevel(true, "")).toEqual({
      mode: "agx",
      value: PC_TONEMAP_AGX_PUNCHY
    });
    expect(resolveToneMappingForLevel(true, "?tonemap=aces2")).toEqual({
      mode: "aces2",
      value: PC_TONEMAP_ACES2
    });
    expect(resolveToneMappingForLevel(false, "?tonemap=agx")).toEqual({
      mode: "agx",
      value: PC_TONEMAP_AGX_PUNCHY
    });
  });

  it("keeps grading, vignette, micro-fringing, and grain restrained across all 5 scenes", () => {
    const kinds = [
      "foundry_pit",
      "neon_district",
      "dust_devil",
      "frostbite",
      "garage"
    ] as const;

    for (const kind of kinds) {
      const p = getBiomeGradingProfile(kind);
      expect(p.exposureScale).toBeGreaterThanOrEqual(0.98);
      expect(p.exposureScale).toBeLessThanOrEqual(1.1);
      expect(p.contrast).toBeGreaterThanOrEqual(0.98);
      expect(p.contrast).toBeLessThanOrEqual(1.06);
      expect(p.saturation).toBeGreaterThanOrEqual(0.9);
      expect(p.saturation).toBeLessThanOrEqual(1.05);
      expect(p.vignetteInner).toBeGreaterThanOrEqual(0.58);
      expect(p.vignetteIntensity).toBeLessThanOrEqual(0.25);
      expect(p.fringingIntensity).toBeLessThanOrEqual(0.8);
      expect(p.grainStrength).toBeGreaterThan(0);
      expect(p.grainStrength).toBeLessThanOrEqual(0.02);
    }
  });

  it("enables LEVEL 10 by default on plain URL while honoring ?level=9 and ?on=10", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBe(10);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 10)).toBe(true);

    const lvl9 = parseVisualFeaturesFromSearch("?level=9");
    expect(isVisualFeatureEnabled(lvl9, 9)).toBe(true);
    expect(isVisualFeatureEnabled(lvl9, 10)).toBe(false);

    const only10 = parseVisualFeaturesFromSearch("?on=10");
    expect(isVisualFeatureEnabled(only10, 9)).toBe(false);
    expect(isVisualFeatureEnabled(only10, 10)).toBe(true);
  });
});
