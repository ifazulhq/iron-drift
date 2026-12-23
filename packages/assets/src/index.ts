export interface AssetManifestEntry {
  readonly id: string;
  readonly type: "model" | "texture" | "audio" | "material";
  readonly path: string;
}

/**
 * Placeholder asset manifest for Phase 0.
 * Vehicle, arena, and audio asset entries will be populated starting in Phase 1.
 */
export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [];
