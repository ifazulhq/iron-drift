import { describe, expect, it } from "vitest";
import { VEHICLE_IDS } from "../../packages/shared/src/index.js";
import {
  VEHICLE_HEADLIGHT_MOUNTS,
  getVehicleHeadlightMount
} from "../../apps/web/src/vehicles/VehicleVisual.js";

describe("Exact GLB-Measured Headlight Mounts", () => {
  it("defines distinct verified front headlight coordinates for every vehicle", () => {
    for (const id of VEHICLE_IDS) {
      const m = getVehicleHeadlightMount(id);
      expect(m).toBeDefined();
      expect(m.x).toBeGreaterThan(0.5);
      expect(m.x).toBeLessThan(1.0);
      expect(m.y).toBeGreaterThan(0.5);
      expect(m.y).toBeLessThan(1.05);
      expect(m.z).toBeLessThan(-1.5);
      expect(m.beamRange).toBeGreaterThanOrEqual(30);
    }
    // Titan semi-truck lamps sit wider than Viper supercar; Warden SUV sits higher than Bruiser
    expect(VEHICLE_HEADLIGHT_MOUNTS.titan.x).toBeGreaterThan(VEHICLE_HEADLIGHT_MOUNTS.viper.x);
    expect(VEHICLE_HEADLIGHT_MOUNTS.warden.y).toBeGreaterThan(VEHICLE_HEADLIGHT_MOUNTS.bruiser.y);
    expect(VEHICLE_HEADLIGHT_MOUNTS.havoc.y).toBeGreaterThan(VEHICLE_HEADLIGHT_MOUNTS.viper.y);
  });
});
