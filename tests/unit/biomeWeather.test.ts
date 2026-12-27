import { describe, expect, it } from "vitest";
import { getBiomeWeatherConfig } from "../../apps/web/src/rendering/BiomeWeather.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 9 — GPU Biome Weather & Tire Spray (LEVEL 9)", () => {
  it("maps each arena biome to its distinct weather & spray profile", () => {
    expect(getBiomeWeatherConfig("foundry_pit").kind).toBe("embers");
    expect(getBiomeWeatherConfig("neon_district").kind).toBe("rain");
    expect(getBiomeWeatherConfig("dust_devil").kind).toBe("sand");
    expect(getBiomeWeatherConfig("frostbite").kind).toBe("snow");
    expect(getBiomeWeatherConfig("neon_district").particleCount).toBeGreaterThan(1000);
    expect(getBiomeWeatherConfig("foundry_pit").velocity[1]).toBeGreaterThan(0); // embers rise
    expect(getBiomeWeatherConfig("neon_district").velocity[1]).toBeLessThan(0); // rain falls
  });

  it("enables LEVEL 9 by default on plain URL while honoring ?level=8 and ?on=9", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(9);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 9)).toBe(true);

    const lvl8 = parseVisualFeaturesFromSearch("?level=8");
    expect(isVisualFeatureEnabled(lvl8, 8)).toBe(true);
    expect(isVisualFeatureEnabled(lvl8, 9)).toBe(false);

    const only9 = parseVisualFeaturesFromSearch("?on=9");
    expect(isVisualFeatureEnabled(only9, 8)).toBe(false);
    expect(isVisualFeatureEnabled(only9, 9)).toBe(true);
  });
});
