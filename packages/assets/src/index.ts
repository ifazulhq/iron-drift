export type AssetCategory =
  | "vehicle"
  | "environment"
  | "prop"
  | "material"
  | "texture"
  | "hdri"
  | "vfx"
  | "audio"
  | "ui"
  | "font";

export type AssetQualityTier = "low" | "medium" | "high" | "ultra" | "shared";

export type AssetApprovalStatus =
  | "planned"
  | "pending_review"
  | "approved"
  | "deprecated";

export type RuntimeAssetFormat =
  | "glb"
  | "gltf"
  | "ktx2"
  | "basis"
  | "png"
  | "webp"
  | "jpg"
  | "hdr"
  | "dds"
  | "woff2"
  | "ogg"
  | "mp3"
  | "wav";

export interface AssetLodEntry {
  readonly level: 0 | 1 | 2;
  readonly path: string;
  readonly maxDistanceM: number;
  readonly triangleCount?: number;
}

export interface AssetLicenseInfo {
  readonly source: string;
  readonly author: string;
  readonly license: string;
  readonly licenseUrl?: string;
  readonly attributionRequired: boolean;
  readonly commercialUseAllowed: boolean;
  readonly modifications?: string;
}

export interface AssetManifestEntry {
  readonly id: string;
  readonly displayName: string;
  readonly category: AssetCategory;
  readonly format: RuntimeAssetFormat;
  /** Public runtime URL or package import specifier (never fake paths). */
  readonly path: string;
  readonly qualityTier: AssetQualityTier;
  readonly approvalStatus: AssetApprovalStatus;
  readonly license: AssetLicenseInfo;
  readonly fileSizeBytes?: number;
  readonly textureDimensions?: string;
  readonly triangleCount?: number;
  readonly materialCount?: number;
  readonly lods?: readonly AssetLodEntry[];
  readonly dependencies?: readonly string[];
  /** Optional content hash or version tag used for cache busting. */
  readonly version?: string;
}

export interface AssetValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

function vinishVehicleEntry(
  id: string,
  displayName: string,
  sourceSlug: string,
  fileSizeBytes: number,
  triangleCount: number,
  materialCount: number
): AssetManifestEntry {
  return {
    id: `vehicle-${id}-glb`,
    displayName,
    category: "vehicle",
    format: "glb",
    path: `/models/vehicles/${id}.glb`,
    fileSizeBytes,
    triangleCount,
    materialCount,
    qualityTier: "high",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: `https://vinish.dev/models/${sourceSlug}`,
      author: "vinish.dev",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      attributionRequired: true,
      commercialUseAllowed: true,
      modifications:
        "Runtime 180 deg Y alignment, wheel/steer rig wrappers, PlayCanvas clearcoat PBR, paint/rim/decal tinting, headlight/brake-light emission"
    }
  };
}

function polyHavenTexture(
  categoryPrefix: "garage" | "arena",
  name: string,
  mapKind: "Diffuse" | "nor_gl" | "Rough",
  slug: string
): AssetManifestEntry {
  return {
    id: `tex-${categoryPrefix}-${name}-${mapKind.toLowerCase()}`,
    displayName: `${categoryPrefix === "arena" ? "Arena" : "Garage"} ${name} (${mapKind})`,
    category: "texture",
    format: "jpg",
    path: `/textures/${categoryPrefix}/${name}_${mapKind}.jpg`,
    textureDimensions: "1024x1024",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: `https://polyhaven.com/a/${slug}`,
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true
    }
  };
}

/**
 * Authoritative runtime asset manifest matching assets/manifests/asset-manifest.json.
 * Only assets ACTUALLY present in the repository are listed here.
 */
export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [
  {
    id: "font-barlow-condensed",
    displayName: "Barlow Condensed (700, 800)",
    category: "font",
    format: "woff2",
    path: "@fontsource/barlow-condensed/latin-700.css",
    qualityTier: "shared",
    approvalStatus: "approved",
    dependencies: ["@fontsource/barlow-condensed/latin-800.css"],
    license: {
      source: "@fontsource/barlow-condensed (npm)",
      author: "Jeremy Tribby / Fontsource",
      license: "SIL OFL 1.1",
      licenseUrl: "https://openfontlicense.org/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Self-hosted Latin weights 700 and 800 bundled via Vite"
    }
  },
  {
    id: "font-inter",
    displayName: "Inter (400, 600, 700)",
    category: "font",
    format: "woff2",
    path: "@fontsource/inter/latin-400.css",
    qualityTier: "shared",
    approvalStatus: "approved",
    dependencies: [
      "@fontsource/inter/latin-600.css",
      "@fontsource/inter/latin-700.css"
    ],
    license: {
      source: "@fontsource/inter (npm)",
      author: "Rasmus Andersson / Fontsource",
      license: "SIL OFL 1.1",
      licenseUrl: "https://openfontlicense.org/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Self-hosted Latin weights 400, 600, and 700 bundled via Vite"
    }
  },
  vinishVehicleEntry("viper", "Viper — GT Race Supercar", "supercars/#gt-race-supercar", 3970140, 108003, 59),
  vinishVehicleEntry("bruiser", "Bruiser — Supercharged Street Machine", "muscle-cars/#supercharged-street-machine", 3763180, 125119, 54),
  vinishVehicleEntry("titan", "Titan — Tractor Unit", "trucks/#tractor-unit", 4502268, 109172, 63),
  vinishVehicleEntry("raptor", "Raptor — Widebody Drift Coupe", "sports-cars/#widebody-drift-coupe", 3868768, 109504, 61),
  vinishVehicleEntry("phantom", "Phantom — Electric Hypercar", "supercars/#electric-hypercar", 3974016, 108820, 59),
  vinishVehicleEntry("havoc", "Havoc — Trail Pickup", "pickups/#trail-pickup", 4818220, 133955, 65),
  vinishVehicleEntry("warden", "Warden — Rugged SUV", "pickups/#rugged-suv", 4627384, 132094, 63),
  {
    id: "hdri-garage-studio",
    displayName: "Auto Service 1K HDRI (envAtlas)",
    category: "hdri",
    format: "hdr",
    path: "/hdri/auto_service_1k.hdr",
    fileSizeBytes: 1649107,
    textureDimensions: "1024x512",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/auto_service",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications:
        "Converted at runtime to PlayCanvas PMREM envAtlas via EnvLighting.generateAtlas()"
    }
  },
  {
    id: "hdri-foundry-sunset",
    displayName: "Industrial Sunset Pure Sky 1K HDRI (envAtlas)",
    category: "hdri",
    format: "hdr",
    path: "/hdri/industrial_sunset_puresky_1k.hdr",
    fileSizeBytes: 1158432,
    textureDimensions: "1024x512",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/industrial_sunset_puresky",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Converted at runtime to PlayCanvas envAtlas + skybox cubemap"
    }
  },
  {
    id: "hdri-hangar",
    displayName: "Small Hangar 01 1K HDRI (envAtlas)",
    category: "hdri",
    format: "hdr",
    path: "/hdri/small_hangar_01_1k.hdr",
    fileSizeBytes: 1697028,
    textureDimensions: "1024x512",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/small_hangar_01",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Converted at runtime to PlayCanvas envAtlas + skybox cubemap"
    }
  },
  {
    id: "hdri-desert-road",
    displayName: "Nowhere Road 1K HDRI (envAtlas)",
    category: "hdri",
    format: "hdr",
    path: "/hdri/nowhere_road_1k.hdr",
    fileSizeBytes: 1490435,
    textureDimensions: "1024x512",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/nowhere_road",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Converted at runtime to PlayCanvas envAtlas + skybox cubemap"
    }
  },
  polyHavenTexture("garage", "brushed_concrete", "Diffuse", "brushed_concrete"),
  polyHavenTexture("garage", "brushed_concrete", "nor_gl", "brushed_concrete"),
  polyHavenTexture("garage", "brushed_concrete", "Rough", "brushed_concrete"),
  polyHavenTexture("garage", "corrugated_iron", "Diffuse", "corrugated_iron"),
  polyHavenTexture("garage", "corrugated_iron", "nor_gl", "corrugated_iron"),
  polyHavenTexture("garage", "corrugated_iron", "Rough", "corrugated_iron"),
  polyHavenTexture("garage", "brick_4", "Diffuse", "brick_4"),
  polyHavenTexture("garage", "brick_4", "nor_gl", "brick_4"),
  polyHavenTexture("garage", "brick_4", "Rough", "brick_4"),
  polyHavenTexture("garage", "metal_plate_02", "Diffuse", "metal_plate_02"),
  polyHavenTexture("garage", "metal_plate_02", "nor_gl", "metal_plate_02"),
  polyHavenTexture("garage", "metal_plate_02", "Rough", "metal_plate_02"),
  polyHavenTexture("arena", "asphalt_floor", "Diffuse", "asphalt_floor"),
  polyHavenTexture("arena", "asphalt_floor", "nor_gl", "asphalt_floor"),
  polyHavenTexture("arena", "asphalt_floor", "Rough", "asphalt_floor"),
  polyHavenTexture("arena", "factory_wall", "Diffuse", "factory_wall"),
  polyHavenTexture("arena", "factory_wall", "nor_gl", "factory_wall"),
  polyHavenTexture("arena", "factory_wall", "Rough", "factory_wall"),
  polyHavenTexture("arena", "metal_grate_rusty", "Diffuse", "metal_grate_rusty"),
  polyHavenTexture("arena", "metal_grate_rusty", "nor_gl", "metal_grate_rusty"),
  {
    id: "hdri-neon-city",
    displayName: "Shanghai Bund 1K Night HDRI (envAtlas)",
    category: "hdri",
    format: "hdr",
    path: "/hdri/shanghai_bund_1k.hdr",
    fileSizeBytes: 1640377,
    textureDimensions: "1024x512",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/shanghai_bund",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Converted at runtime to PlayCanvas envAtlas + skybox cubemap"
    }
  },
  {
    id: "hdri-arctic-snow",
    displayName: "Snow Field 2 Pure Sky 1K HDRI (envAtlas)",
    category: "hdri",
    format: "hdr",
    path: "/hdri/snow_field_2_puresky_1k.hdr",
    fileSizeBytes: 1012239,
    textureDimensions: "1024x512",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/snow_field_2_puresky",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true,
      modifications: "Converted at runtime to PlayCanvas envAtlas + skybox cubemap"
    }
  },
  {
    id: "prop-concrete-barrier",
    displayName: "Concrete Road Barrier (Photogrammetry)",
    category: "prop",
    format: "gltf",
    path: "/models/props/concrete_road_barrier/concrete_road_barrier.gltf",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/concrete_road_barrier",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true
    }
  },
  {
    id: "prop-barrel",
    displayName: "Rusted Industrial Barrel (Photogrammetry)",
    category: "prop",
    format: "gltf",
    path: "/models/props/Barrel_01/Barrel_01.gltf",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/Barrel_01",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true
    }
  },
  {
    id: "prop-boulder",
    displayName: "Natural Boulder Rock (Photogrammetry)",
    category: "prop",
    format: "gltf",
    path: "/models/props/boulder_01/boulder_01.gltf",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/boulder_01",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true
    }
  },
  {
    id: "prop-floodlight",
    displayName: "Tripod Work Flood Lights (Photogrammetry)",
    category: "prop",
    format: "gltf",
    path: "/models/props/flood_lights/flood_lights.gltf",
    qualityTier: "shared",
    approvalStatus: "approved",
    version: "1",
    license: {
      source: "https://polyhaven.com/a/flood_lights",
      author: "Poly Haven",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attributionRequired: false,
      commercialUseAllowed: true
    }
  },
  polyHavenTexture("arena", "metal_grate_rusty", "Rough", "metal_grate_rusty"),
  polyHavenTexture("arena", "asphalt_pit_lane", "Diffuse", "asphalt_pit_lane"),
  polyHavenTexture("arena", "asphalt_pit_lane", "nor_gl", "asphalt_pit_lane"),
  polyHavenTexture("arena", "asphalt_pit_lane", "Rough", "asphalt_pit_lane"),
  polyHavenTexture("arena", "concrete_wall_005", "Diffuse", "concrete_wall_005"),
  polyHavenTexture("arena", "concrete_wall_005", "nor_gl", "concrete_wall_005"),
  polyHavenTexture("arena", "concrete_wall_005", "Rough", "concrete_wall_005"),
  polyHavenTexture("arena", "rusty_metal_02", "Diffuse", "rusty_metal_02"),
  polyHavenTexture("arena", "rusty_metal_02", "nor_gl", "rusty_metal_02"),
  polyHavenTexture("arena", "rusty_metal_02", "Rough", "rusty_metal_02"),
  polyHavenTexture("arena", "red_sand", "Diffuse", "red_sand"),
  polyHavenTexture("arena", "red_sand", "nor_gl", "red_sand"),
  polyHavenTexture("arena", "red_sand", "Rough", "red_sand"),
  polyHavenTexture("arena", "red_sandstone_wall", "Diffuse", "red_sandstone_wall"),
  polyHavenTexture("arena", "red_sandstone_wall", "nor_gl", "red_sandstone_wall"),
  polyHavenTexture("arena", "red_sandstone_wall", "Rough", "red_sandstone_wall"),
  polyHavenTexture("arena", "asphalt_snow", "Diffuse", "asphalt_snow"),
  polyHavenTexture("arena", "asphalt_snow", "nor_gl", "asphalt_snow"),
  polyHavenTexture("arena", "asphalt_snow", "Rough", "asphalt_snow"),
  polyHavenTexture("arena", "snow_02", "Diffuse", "snow_02"),
  polyHavenTexture("arena", "snow_02", "nor_gl", "snow_02"),
  polyHavenTexture("arena", "snow_02", "Rough", "snow_02")
];

export function getAssetById(
  id: string,
  manifest: readonly AssetManifestEntry[] = ASSET_MANIFEST
): AssetManifestEntry | undefined {
  for (let i = 0; i < manifest.length; i++) {
    const entry = manifest[i];
    if (entry && entry.id === id) return entry;
  }
  return undefined;
}

export function getAssetsByCategory(
  category: AssetCategory,
  manifest: readonly AssetManifestEntry[] = ASSET_MANIFEST
): AssetManifestEntry[] {
  return manifest.filter((entry) => entry.category === category);
}

/**
 * Validates required provenance, license, and metadata fields on a manifest entry.
 * Rejects assets without commercial permission or empty source/license strings.
 */
export function validateAssetManifestEntry(
  entry: AssetManifestEntry
): AssetValidationResult {
  const errors: string[] = [];

  if (!entry.id.trim()) errors.push("id is required");
  if (!entry.displayName.trim()) errors.push("displayName is required");
  if (!entry.path.trim()) errors.push("path is required");
  if (!entry.license.source.trim()) errors.push("license.source is required");
  if (!entry.license.author.trim()) errors.push("license.author is required");
  if (!entry.license.license.trim()) errors.push("license.license is required");
  if (entry.approvalStatus === "approved" && !entry.license.commercialUseAllowed) {
    errors.push("approved assets must permit commercial use");
  }
  if (entry.fileSizeBytes !== undefined && entry.fileSizeBytes < 0) {
    errors.push("fileSizeBytes must be non-negative");
  }
  if (entry.triangleCount !== undefined && entry.triangleCount < 0) {
    errors.push("triangleCount must be non-negative");
  }
  if (entry.lods) {
    for (const lod of entry.lods) {
      if (!lod.path.trim()) errors.push(`LOD${lod.level} path is required`);
      if (lod.maxDistanceM <= 0) {
        errors.push(`LOD${lod.level} maxDistanceM must be positive`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
