import { describe, expect, it } from "vitest";
import {
  ASSET_MANIFEST,
  getAssetById,
  getAssetsByCategory,
  validateAssetManifestEntry
} from "../../packages/assets/src/index.js";

describe("Visual Foundation — Asset Manifest & Licensing Schema", () => {
  it("contains only valid, commercially licensed entries", () => {
    expect(ASSET_MANIFEST.length).toBe(61);
    for (const entry of ASSET_MANIFEST) {
      const res = validateAssetManifestEntry(entry);
      expect(res.errors).toEqual([]);
      expect(res.valid).toBe(true);
    }
  });

  it("registers all 7 distinct CC-BY-4.0 vehicle GLBs plus CC0 HDRI and workshop textures", () => {
    const vehicles = getAssetsByCategory("vehicle");
    expect(vehicles.length).toBe(7);
    for (const id of ["viper", "bruiser", "titan", "raptor", "phantom", "havoc", "warden"]) {
      const entry = getAssetById(`vehicle-${id}-glb`);
      expect(entry?.format).toBe("glb");
      expect(entry?.approvalStatus).toBe("approved");
      expect(entry?.license.commercialUseAllowed).toBe(true);
      expect(entry?.license.attributionRequired).toBe(true);
    }

    expect(getAssetsByCategory("font").length).toBe(2);
    expect(getAssetsByCategory("hdri").length).toBe(6);
    expect(getAssetsByCategory("prop").length).toBe(4);
    expect(getAssetById("hdri-garage-studio")?.license.license).toBe("CC0 1.0");
    expect(getAssetById("hdri-foundry-sunset")?.license.license).toBe("CC0 1.0");
    expect(getAssetById("hdri-neon-city")?.license.license).toBe("CC0 1.0");
    expect(getAssetById("hdri-arctic-snow")?.license.license).toBe("CC0 1.0");
    expect(getAssetsByCategory("texture").length).toBe(42);
    expect(getAssetById("non-existent-vehicle")).toBeUndefined();
  });

  it("rejects approved entries missing commercial license permission or required metadata", () => {
    const invalid = validateAssetManifestEntry({
      id: "",
      displayName: "Bad Asset",
      category: "vehicle",
      format: "glb",
      path: "",
      qualityTier: "high",
      approvalStatus: "approved",
      license: {
        source: "",
        author: "",
        license: "Non-Commercial",
        attributionRequired: true,
        commercialUseAllowed: false
      },
      lods: [{ level: 0, path: "", maxDistanceM: 0 }]
    });

    expect(invalid.valid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThanOrEqual(5);
  });
});
