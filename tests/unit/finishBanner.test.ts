import { describe, expect, it } from "vitest";
import {
  MATCH_FINISH_HOLD_MS,
  getFinishBannerSpec
} from "../../apps/web/src/ui/LaunchTransition.js";

describe("Match-finish 3D banner specification", () => {
  it("holds for 6-7 seconds (6500ms) across all placements", () => {
    expect(MATCH_FINISH_HOLD_MS).toBeGreaterThanOrEqual(6000);
    expect(MATCH_FINISH_HOLD_MS).toBeLessThanOrEqual(7000);
  });

  it("returns exact champion, 2nd, 3rd, and game-over texts for VS AI", () => {
    const p1 = getFinishBannerSpec(1, "vs_ai");
    expect(p1.headline).toBe("CONGRATULATIONS");
    expect(p1.subline).toBe("YOU ARE THE CHAMPION");
    expect(p1.theme).toBe("gold");
    expect(p1.celebratory).toBe(true);
    expect(p1.badge).toContain("#1 PLACE · VS AI");

    const p2 = getFinishBannerSpec(2, "vs_ai");
    expect(p2.headline).toBe("CONGRATULATIONS");
    expect(p2.subline).toBe("FOR THE 2ND POSITION");
    expect(p2.theme).toBe("silver");
    expect(p2.celebratory).toBe(true);

    const p3 = getFinishBannerSpec(3, "vs_ai");
    expect(p3.headline).toBe("CONGRATULATIONS");
    expect(p3.subline).toBe("FOR THE 3RD POSITION");
    expect(p3.theme).toBe("bronze");
    expect(p3.celebratory).toBe(true);

    const p4 = getFinishBannerSpec(4, "vs_ai");
    expect(p4.headline).toBe("GAME OVER");
    expect(p4.subline).toBe("BETTER LUCK NEXT TIME");
    expect(p4.theme).toBe("crimson");
    expect(p4.celebratory).toBe(false);
    expect(p4.badge).toContain("#4 PLACE · VS AI");
  });

  it("adapts badge labels for Online Multiplayer and team outcomes", () => {
    const mpWin = getFinishBannerSpec(1, "multiplayer", "won");
    expect(mpWin.badge).toBe("#1 PLACE · MULTIPLAYER · TEAM VICTORY");

    const mpLoss = getFinishBannerSpec(5, "multiplayer", "lost");
    expect(mpLoss.headline).toBe("GAME OVER");
    expect(mpLoss.subline).toBe("BETTER LUCK NEXT TIME");
    expect(mpLoss.badge).toBe("#5 PLACE · MULTIPLAYER · TEAM DEFEAT");
  });
});
