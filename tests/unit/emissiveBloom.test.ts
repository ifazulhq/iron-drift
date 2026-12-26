import { describe, expect, it } from "vitest";
import { selectNearestLights } from "../../apps/web/src/rendering/ProximityLightPool.js";
import {
  MAX_IMPLEMENTED_VISUAL_LEVEL,
  isVisualFeatureEnabled,
  parseVisualFeaturesFromSearch
} from "../../apps/web/src/rendering/VisualFeatures.js";

describe("Visual Pipeline Step 6 — HDR Emissive Lights & Bloom (LEVEL 6)", () => {
  it("caps proximity lights, respects priority, and fades distant emitters smoothly to zero", () => {
    const lights = [
      { x: 0, y: 1, z: 0, r: 1, g: 0.5, b: 0.1, intensity: 4.0, range: 12, priority: 0 },
      { x: 10, y: 1, z: 0, r: 1, g: 0.2, b: 0.1, intensity: 6.0, range: 16, priority: 2 },
      { x: 68, y: 1, z: 0, r: 0.2, g: 0.8, b: 1, intensity: 3.0, range: 14, priority: 0 },
      { x: 120, y: 1, z: 0, r: 1, g: 1, b: 1, intensity: 5.0, range: 12, priority: 0 }
    ];

    const picked = selectNearestLights(lights, 0, 1, 0, 2, 48, 86);
    expect(picked.length).toBe(2);
    // High-priority explosion at 10m beats lower-priority emitter
    expect(picked[0]?.x).toBe(10);
    expect(picked[0]?.fadedIntensity).toBeCloseTo(6.0, 3);
    expect(picked[1]?.x).toBe(0);

    // Distant emitter inside fade window softens cleanly; beyond 86m culled
    const withFar = selectNearestLights(lights, 0, 1, 0, 4, 48, 86);
    expect(withFar.length).toBe(3);
    const far = withFar.find((l) => l.x === 68);
    expect(far).toBeDefined();
    expect(far!.fadedIntensity).toBeLessThan(3.0);
    expect(far!.fadedIntensity).toBeGreaterThan(0);
  });

  it("enables LEVEL 6 by default on plain URL while honoring ?level=5 and ?on=6", () => {
    expect(MAX_IMPLEMENTED_VISUAL_LEVEL).toBeGreaterThanOrEqual(6);

    const plain = parseVisualFeaturesFromSearch("");
    expect(isVisualFeatureEnabled(plain, 6)).toBe(true);

    const lvl5 = parseVisualFeaturesFromSearch("?level=5");
    expect(isVisualFeatureEnabled(lvl5, 5)).toBe(true);
    expect(isVisualFeatureEnabled(lvl5, 6)).toBe(false);

    const only6 = parseVisualFeaturesFromSearch("?on=6");
    expect(isVisualFeatureEnabled(only6, 5)).toBe(false);
    expect(isVisualFeatureEnabled(only6, 6)).toBe(true);
  });
});
