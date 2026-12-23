import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOADOUT,
  PAINT_OPTIONS,
  estimateMatchXpPreview,
  findCosmeticHex,
  sanitizeLoadout
} from "../../packages/shared/src/index.js";

describe("Phase 8 — Cosmetics, Loadout & XP Preview", () => {
  it("sanitizes invalid loadout entries safely back to defaults", () => {
    const clean = sanitizeLoadout({
      vehicleId: "titan",
      paint: "ember",
      wheels: "invalid_wheel" as never,
      decal: "twin_stripe",
      bodyKit: "aero",
      underglow: "cyan",
      exhaust: "ion"
    });
    expect(clean.vehicleId).toBe("titan");
    expect(clean.paint).toBe("ember");
    expect(clean.wheels).toBe(DEFAULT_LOADOUT.wheels);
    expect(clean.decal).toBe("twin_stripe");
    expect(clean.underglow).toBe("cyan");
  });

  it("looks up cosmetic hex values safely with fallback", () => {
    expect(findCosmeticHex(PAINT_OPTIONS, "ember", "#000")).toBe("#B54D1C");
    expect(findCosmeticHex(PAINT_OPTIONS, "nonexistent" as never, "#123456")).toBe("#123456");
  });

  it("computes accurate XP preview breakdowns", () => {
    const win = estimateMatchXpPreview(3, 2, true);
    expect(win.base).toBe(100);
    expect(win.kills).toBe(120);
    expect(win.assists).toBe(40);
    expect(win.victory).toBe(120);
    expect(win.total).toBe(380);

    const loss = estimateMatchXpPreview(0, 0, false);
    expect(loss.total).toBe(100);
  });
});
