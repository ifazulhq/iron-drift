import { describe, expect, it } from "vitest";
import { getVehicleConfig } from "../../packages/shared/src/index.js";
import { computeContactShadowScale } from "../../apps/web/src/vehicles/VehicleVisual.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 4 — GTAO / SSAO & Contact Shadows (LEVEL 4)", () => {
  it("scales soft contact shadows proportionally to each vehicle class footprint", () => {
    const viper = computeContactShadowScale(getVehicleConfig("viper").dimensions);
    const bruiser = computeContactShadowScale(getVehicleConfig("bruiser").dimensions);
    const titan = computeContactShadowScale(getVehicleConfig("titan").dimensions);

    expect(titan.scaleZ).toBeGreaterThan(bruiser.scaleZ);
    expect(bruiser.scaleX).toBeGreaterThanOrEqual(viper.scaleX);
    expect(viper.scaleX).toBeGreaterThan(2.0);
    expect(viper.scaleZ).toBeGreaterThan(4.5);
  });

  it("enables LEVEL 4 by default on plain URL while honoring ?level=3 and ?on=4", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(4);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 4)).toBe(true);

    const lvl3 = parseVisualFeaturesFromSearch("?level=3");
    expect(isVisualFeatureEnabled(lvl3, 3)).toBe(true);
    expect(isVisualFeatureEnabled(lvl3, 4)).toBe(false);

    const only4 = parseVisualFeaturesFromSearch("?on=4");
    expect(isVisualFeatureEnabled(only4, 3)).toBe(false);
    expect(isVisualFeatureEnabled(only4, 4)).toBe(true);
  });
});
