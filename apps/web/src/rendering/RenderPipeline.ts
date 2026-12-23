import * as pc from "playcanvas";
import {
  getGraphicsPresetConfig,
  type GraphicsPreset,
  type GraphicsPresetConfig,
  type ShadowFilterTier
} from "@iron-drift/ui";
import type { AssetLoader } from "../assets/AssetLoader";

export interface RenderPipelineOptions {
  readonly preset: GraphicsPreset;
  readonly exposure: number;
  readonly toneMapping?: number;
  readonly camera?: pc.CameraComponent | null;
  readonly primaryLight?: pc.LightComponent | null;
  /** Optional scene-specific shadow distance ceiling (e.g., tighter frustum inside Garage). */
  readonly maxShadowDistance?: number;
  readonly devicePixelRatio?: number;
}

function mapShadowType(tier: ShadowFilterTier): number {
  switch (tier) {
    case "pcf5_32f":
      return pc.SHADOW_PCF5_32F;
    case "pcf3_32f":
      return pc.SHADOW_PCF3_32F;
    case "pcf1_16f":
    default:
      return pc.SHADOW_PCF1_16F;
  }
}

/**
 * Shared PlayCanvas 2.25 rendering configuration helper.
 * Centralizes tone mapping, exposure, IBL envAtlas loading/baking, shadow tiers,
 * and DPR scaling across Garage, Arena, and Combat scenes so no duplicate
 * rendering pipelines accumulate.
 *
 * Uses WebGL 2 compatible APIs only (optional WebGPU remains opt-in).
 */
export function configureCameraToneMapping(
  camera: pc.CameraComponent,
  exposure: number,
  toneMapping: number = pc.TONEMAP_ACES2
): void {
  camera.toneMapping = toneMapping;
  const app = camera.system.app;
  app.scene.exposure = exposure;
}

export function configurePrimaryShadowLight(
  light: pc.LightComponent,
  config: GraphicsPresetConfig,
  maxShadowDistance?: number
): void {
  if (!config.shadowsEnabled || config.shadowType === "none") {
    light.castShadows = false;
    light.shadowUpdateMode = pc.SHADOWUPDATE_NONE;
    return;
  }

  light.castShadows = true;
  light.shadowUpdateMode = pc.SHADOWUPDATE_REALTIME;
  light.shadowType = mapShadowType(config.shadowType);
  light.shadowResolution = config.shadowResolution;
  light.shadowDistance = maxShadowDistance
    ? Math.min(config.shadowDistance, maxShadowDistance)
    : config.shadowDistance;
  // Cascaded shadow maps give razor-sharp contact shadows near vehicles
  // while preserving crisp bunker, ramp, barrier, and wall shadows across the 140m arena.
  // High uses 3 cascades (25% less shadow-pass cost than 4 while preserving near-car sharpness).
  light.numCascades =
    maxShadowDistance && maxShadowDistance <= 32
      ? 1
      : config.id === "ultra"
        ? 4
        : config.id === "high"
          ? 3
          : 2;
  light.cascadeDistribution = 0.62;
  // PlayCanvas default shadowBias is -0.0005; previous 0.2 caused severe Peter-Panning.
  light.shadowBias = maxShadowDistance && maxShadowDistance <= 32 ? 0.006 : 0.012;
  light.normalOffsetBias = maxShadowDistance && maxShadowDistance <= 32 ? 0.025 : 0.045;
}

export function setEnvironmentAtlas(
  app: pc.Application,
  envAtlas: pc.Texture | null,
  skyboxIntensity = 1.0
): void {
  app.scene.envAtlas = envAtlas;
  app.scene.skyboxIntensity = skyboxIntensity;
}

/**
 * Loads an equirectangular .hdr asset (auto-parsed by PlayCanvas HdrParser as RGBE)
 * and converts it into a PMREM envAtlas via pc.EnvLighting.generateAtlas().
 * Returns the generated Texture so the caller can destroy() it on scene teardown.
 */
export async function loadAndGenerateEnvAtlas(
  loader: AssetLoader,
  manifestAssetId: string
): Promise<pc.Texture | null> {
  try {
    const asset = await loader.loadFromManifest(manifestAssetId);
    const hdrTex = asset.resource as pc.Texture | null | undefined;
    if (!hdrTex) {
      console.warn(`[RenderPipeline] HDR asset "${manifestAssetId}" returned no texture.`);
      return null;
    }
    return pc.EnvLighting.generateAtlas(hdrTex);
  } catch (err) {
    console.warn(`[RenderPipeline] Could not load envAtlas "${manifestAssetId}":`, err);
    return null;
  }
}

export function applyRenderPipelinePreset(
  app: pc.Application,
  options: RenderPipelineOptions
): GraphicsPresetConfig {
  const config = getGraphicsPresetConfig(options.preset);
  const rawDpr =
    options.devicePixelRatio ?? (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
  app.graphicsDevice.maxPixelRatio = Math.min(config.maxPixelRatio, Math.max(1, rawDpr));
  app.resizeCanvas();

  if (options.camera) {
    configureCameraToneMapping(
      options.camera,
      options.exposure,
      options.toneMapping ?? pc.TONEMAP_ACES2
    );
  } else {
    app.scene.exposure = options.exposure;
  }

  if (options.primaryLight) {
    configurePrimaryShadowLight(options.primaryLight, config, options.maxShadowDistance);
  }

  return config;
}
