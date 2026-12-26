import { describe, expect, it } from "vitest";
import {
  createSeededRng,
  createVisualFeatureStateForLevel,
  formatVisualFeatureSummary,
  hashVisualSeed,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 0 — Feature Switches & Deterministic PRNG", () => {
  it("disables all features with ?on= (empty) baseline switch", () => {
    const state = parseVisualFeaturesFromSearch("?on=", 10);
    expect(state.level).toBe(0);
    expect(state.source).toBe("on");
    expect(state.enabled.size).toBe(0);
    expect(isVisualFeatureEnabled(state, 1)).toBe(false);
    expect(isVisualFeatureEnabled(state, 10)).toBe(false);
    expect(formatVisualFeatureSummary(state)).toBe("LEVEL 0 · BASELINE");
  });

  it("enables only requested IDs with ?on=1,4,6", () => {
    const state = parseVisualFeaturesFromSearch("?on=1,4,6,99,abc");
    expect(state.level).toBeNull();
    expect(state.source).toBe("on");
    expect(isVisualFeatureEnabled(state, 1)).toBe(true);
    expect(isVisualFeatureEnabled(state, 4)).toBe(true);
    expect(isVisualFeatureEnabled(state, 6)).toBe(true);
    expect(isVisualFeatureEnabled(state, 2)).toBe(false);
    expect(isVisualFeatureEnabled(state, 10)).toBe(false);
    expect(formatVisualFeatureSummary(state)).toBe("CUSTOM [1,4,6]");
  });

  it("enables progressive stack with ?level=N and clamps out-of-range values", () => {
    const s3 = parseVisualFeaturesFromSearch("?level=3");
    expect(s3.level).toBe(3);
    expect(isVisualFeatureEnabled(s3, 1)).toBe(true);
    expect(isVisualFeatureEnabled(s3, 3)).toBe(true);
    expect(isVisualFeatureEnabled(s3, 4)).toBe(false);
    expect(formatVisualFeatureSummary(s3)).toBe("LEVEL 3");

    const sHigh = createVisualFeatureStateForLevel(42);
    expect(sHigh.level).toBe(10);
    expect(sHigh.enabled.size).toBe(10);

    const sNeg = createVisualFeatureStateForLevel(-5);
    expect(sNeg.level).toBe(0);
    expect(sNeg.enabled.size).toBe(0);
  });

  it("defaults plain URL to max implemented level", () => {
    const baseline = parseVisualFeaturesFromSearch("", 0);
    expect(baseline.level).toBe(0);
    expect(baseline.source).toBe("plain");
    expect(baseline.enabled.size).toBe(0);

    const future = parseVisualFeaturesFromSearch("", 5);
    expect(future.level).toBe(5);
    expect(future.enabled.size).toBe(5);
  });

  it("produces reproducible deterministic sequences from mulberry32 and FNV-1a seeds", () => {
    const seed = hashVisualSeed("foundry_pit");
    expect(seed).toBe(hashVisualSeed("foundry_pit"));
    expect(seed).not.toBe(hashVisualSeed("neon_district"));

    const a = createSeededRng(seed);
    const b = createSeededRng(seed);
    for (let i = 0; i < 25; i++) {
      const va = a();
      const vb = b();
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
    }
  });
});
