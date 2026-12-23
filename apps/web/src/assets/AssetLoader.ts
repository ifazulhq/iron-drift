import type * as pc from "playcanvas";
import { getAssetById, type AssetManifestEntry } from "@iron-drift/assets";

export type LoadedAssetKind = "container" | "texture";

interface CachedAsset {
  readonly asset: pc.Asset;
  readonly kind: LoadedAssetKind;
}

/**
 * Shared PlayCanvas GLB/glTF & Texture loader with:
 *  - Deduplicated in-flight promises (no duplicate network fetches)
 *  - Manifest metadata lookup via @iron-drift/assets
 *  - Explicit diagnostics on missing or failed assets (never fakes success)
 *  - Deterministic disposal for scene transitions
 */
export class AssetLoader {
  private readonly cache = new Map<string, CachedAsset>();
  private readonly inFlight = new Map<string, Promise<pc.Asset>>();

  constructor(private readonly app: pc.Application) {}

  getEntry(assetId: string): AssetManifestEntry | undefined {
    return getAssetById(assetId);
  }

  loadGlb(url: string, cacheKey = url): Promise<pc.Asset> {
    return this.load(cacheKey, url, "container");
  }

  loadTexture(url: string, cacheKey = url): Promise<pc.Asset> {
    return this.load(cacheKey, url, "texture");
  }

  async loadFromManifest(assetId: string): Promise<pc.Asset> {
    const entry = getAssetById(assetId);
    if (!entry) {
      const msg = `[AssetLoader] Missing manifest entry for assetId="${assetId}".`;
      console.error(msg);
      throw new Error(msg);
    }

    if (entry.format === "glb" || entry.format === "gltf") {
      return this.loadGlb(entry.path, entry.id);
    }
    if (
      entry.format === "png" ||
      entry.format === "webp" ||
      entry.format === "jpg" ||
      entry.format === "hdr" ||
      entry.format === "dds" ||
      entry.format === "ktx2" ||
      entry.format === "basis"
    ) {
      return this.loadTexture(entry.path, entry.id);
    }

    const msg = `[AssetLoader] Unsupported runtime asset format "${entry.format}" for "${entry.id}".`;
    console.error(msg);
    throw new Error(msg);
  }

  /**
   * Instantiates a previously loaded GLB container asset as a PlayCanvas entity hierarchy.
   * Returns null and logs explicitly if not cached.
   */
  instantiateGlb(cacheKey: string, entityName?: string): pc.Entity | null {
    const cached = this.cache.get(cacheKey);
    if (!cached || cached.kind !== "container") {
      console.warn(`[AssetLoader] Container asset "${cacheKey}" is not loaded.`);
      return null;
    }

    const resource = cached.asset.resource as pc.ContainerResource | null | undefined;
    if (!resource || typeof resource.instantiateRenderEntity !== "function") {
      console.warn(`[AssetLoader] Container asset "${cacheKey}" has no renderable resource.`);
      return null;
    }

    const entity = resource.instantiateRenderEntity();
    if (entityName) entity.name = entityName;
    return entity;
  }

  getTexture(cacheKey: string): pc.Texture | null {
    const cached = this.cache.get(cacheKey);
    if (!cached || cached.kind !== "texture") return null;
    return (cached.asset.resource as pc.Texture | null | undefined) ?? null;
  }

  has(cacheKey: string): boolean {
    return this.cache.has(cacheKey);
  }

  unload(cacheKey: string): void {
    const cached = this.cache.get(cacheKey);
    if (!cached) return;
    this.app.assets.remove(cached.asset);
    cached.asset.unload();
    this.cache.delete(cacheKey);
  }

  dispose(): void {
    for (const key of Array.from(this.cache.keys())) {
      this.unload(key);
    }
    this.inFlight.clear();
  }

  private load(cacheKey: string, url: string, kind: LoadedAssetKind): Promise<pc.Asset> {
    const existing = this.cache.get(cacheKey);
    if (existing) {
      return Promise.resolve(existing.asset);
    }

    const pending = this.inFlight.get(cacheKey);
    if (pending) {
      return pending;
    }

    const promise = new Promise<pc.Asset>((resolve, reject) => {
      this.app.assets.loadFromUrl(url, kind, (err, asset) => {
        this.inFlight.delete(cacheKey);
        if (err || !asset) {
          const reason = err ? String(err) : "empty asset returned";
          console.error(`[AssetLoader] Failed to load ${kind} "${url}": ${reason}`);
          reject(new Error(`Failed to load ${kind} "${url}": ${reason}`));
          return;
        }
        this.cache.set(cacheKey, { asset, kind });
        resolve(asset);
      });
    });

    this.inFlight.set(cacheKey, promise);
    return promise;
  }
}
