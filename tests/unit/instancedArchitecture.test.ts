import { describe, expect, it } from "vitest";
import { computeArenaInstanceBudget } from "../../apps/web/src/arena/InstancedArchitecture.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 1 — GPU-Instanced Biome Architecture (LEVEL 1)", () => {
  it("computes positive multi-layer instance budgets across all 4 arenas", () => {
    for (const arenaId of ["foundry_pit", "neon_district", "dust_devil", "frostbite"] as const) {
      const budget = computeArenaInstanceBudget(arenaId);
      expect(budget.total).toBeGreaterThan(450);
      expect(Object.keys(budget.byCategory).length).toBeGreaterThanOrEqual(6);
    }
  });

  it("enables LEVEL 1 by default on plain URLs while ?on= and ?level=0 disable it", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(1);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 1)).toBe(true);

    const baseline = parseVisualFeaturesFromSearch("?on=");
    expect(isVisualFeatureEnabled(baseline, 1)).toBe(false);

    const lvl0 = parseVisualFeaturesFromSearch("?level=0");
    expect(isVisualFeatureEnabled(lvl0, 1)).toBe(false);

    const only1 = parseVisualFeaturesFromSearch("?on=1");
    expect(isVisualFeatureEnabled(only1, 1)).toBe(true);
    expect(isVisualFeatureEnabled(only1, 2)).toBe(false);
  });
});
