import { describe, expect, it } from "vitest";
import {
  ASSET_MANIFEST,
  getAssetById,
  getAssetsByCategory,
  validateAssetManifestEntry
} from "../../packages/assets/src/index.js";

describe("Visual Foundation — Asset Manifest & Licensing Schema", () => {
  it("contains only valid, commercially licensed entries", () => {
    expect(ASSET_MANIFEST.length).toBe(4);
    for (const entry of ASSET_MANIFEST) {
      const res = validateAssetManifestEntry(entry);
      expect(res.errors).toEqual([]);
      expect(res.valid).toBe(true);
    }
  });

  it("supports lookup by id and category for integrated Bruiser pilot & HDRI", () => {
    expect(getAssetById("font-barlow-condensed")?.format).toBe("woff2");
    expect(getAssetById("non-existent-vehicle")).toBeUndefined();
    expect(getAssetsByCategory("font").length).toBe(2);

    const bruiser = getAssetById("vehicle-bruiser-glb");
    expect(bruiser?.format).toBe("glb");
    expect(bruiser?.approvalStatus).toBe("approved");
    expect(bruiser?.license.commercialUseAllowed).toBe(true);
    expect(bruiser?.license.attributionRequired).toBe(true);

    const hdri = getAssetById("hdri-garage-studio");
    expect(hdri?.format).toBe("hdr");
    expect(hdri?.license.license).toBe("CC0 1.0");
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
