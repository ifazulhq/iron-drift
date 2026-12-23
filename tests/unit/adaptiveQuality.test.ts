import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AdaptiveQualityScaler } from "../../apps/web/src/rendering/AdaptiveQuality.js";

describe("Visual Step 6 — Adaptive DPR Quality Scaler & PWA Raster Icons", () => {
  it("steps DPR down under sustained low FPS and respects the floor", () => {
    const scaler = new AdaptiveQualityScaler(2.0, {
      minScale: 0.65,
      stepSize: 0.1,
      targetLowFps: 40,
      targetHighFps: 56,
      downWindowSec: 1.0,
      upWindowSec: 1.0
    });

    // Feed 30 FPS frames (~0.0333s) for ~3s -> should step down progressively
    let steppedDown = 0;
    for (let i = 0; i < 90; i++) {
      const next = scaler.update(1 / 30);
      if (next !== null) steppedDown++;
    }
    expect(steppedDown).toBeGreaterThanOrEqual(2);
    expect(scaler.pixelRatio).toBeLessThan(2.0);
    expect(scaler.pixelRatio).toBeGreaterThanOrEqual(1.0);
  });

  it("recovers DPR back to ceiling under sustained high FPS without overshooting", () => {
    const scaler = new AdaptiveQualityScaler(1.5, {
      stepSize: 0.25,
      downWindowSec: 0.5,
      upWindowSec: 0.5
    });

    // Force drop first
    for (let i = 0; i < 40; i++) scaler.update(1 / 25);
    expect(scaler.pixelRatio).toBeLessThan(1.5);

    // Recover at 60 FPS
    for (let i = 0; i < 300; i++) scaler.update(1 / 60);
    expect(scaler.pixelRatio).toBe(1.5);
  });

  it("resets pixelRatio cleanly when preset ceiling changes", () => {
    const scaler = new AdaptiveQualityScaler(2.0);
    for (let i = 0; i < 100; i++) scaler.update(1 / 20);
    expect(scaler.pixelRatio).toBeLessThan(2.0);
    expect(scaler.setCeiling(1.25)).toBe(1.25);
    expect(scaler.ceiling).toBe(1.25);
  });

  it("ships valid raster PNG PWA icons with expected dimensions", () => {
    const expected: ReadonlyArray<{ file: string; width: number; height: number }> = [
      { file: "icon-192.png", width: 192, height: 192 },
      { file: "icon-512.png", width: 512, height: 512 },
      { file: "icon-maskable-512.png", width: 512, height: 512 },
      { file: "apple-touch-icon.png", width: 180, height: 180 }
    ];
    for (const item of expected) {
      const fullPath = path.resolve("apps/web/public/icons", item.file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const buf = fs.readFileSync(fullPath);
      // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
      expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(buf.readUInt32BE(16)).toBe(item.width);
      expect(buf.readUInt32BE(20)).toBe(item.height);
    }
  });
});
