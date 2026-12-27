import * as pc from "playcanvas";
import {
  getGraphicsPresetConfig,
  type GraphicsPreset,
  type GraphicsPresetConfig,
  type ShadowFilterTier
} from "@iron-drift/ui";
import type { AssetLoader } from "../assets/AssetLoader";
import {
  formatVisualFeatureSummary,
  isVisualFeatureEnabled,
  type VisualFeatureState
} from "./VisualFeatures";
import {
  getVolumetricFogProfile,
  type VolumetricSceneKind
} from "./VolumetricAtmosphere";
import {
  IronDriftFilmFinishEffect,
  getBiomeGradingProfile,
  resolveToneMappingForLevel
} from "./ColorGrading";

const filmFinishRegistry = new WeakMap<pc.CameraFrame, IronDriftFilmFinishEffect>();

export interface RenderPipelineOptions {
  readonly preset: GraphicsPreset;
  readonly exposure: number;
  readonly toneMapping?: number;
  readonly camera?: pc.CameraComponent | null;
  readonly cameraFrame?: pc.CameraFrame | null;
  readonly visualFeatures?: VisualFeatureState | null;
  readonly volumetricKind?: VolumetricSceneKind;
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

/**
 * Creates a PlayCanvas 2.25 HDR CameraFrame (`RG11B10F` -> `RGBA16F` -> `RGBA8`)
 * initialized cleanly at LEVEL 0 (all post effects disabled, single end-of-frame
 * tone mapping) so future visual steps layer onto one unified HDR buffer.
 */
export function createHdrCameraFrame(
  app: pc.Application,
  camera: pc.CameraComponent | null | undefined,
  toneMapping: number = pc.TONEMAP_ACES2
): pc.CameraFrame | null {
  if (!camera) return null;
  try {
    const frame = new pc.CameraFrame(app, camera);
    frame.rendering.renderFormats = [
      pc.PIXELFORMAT_RG11B10F,
      pc.PIXELFORMAT_RGBA16F,
      pc.PIXELFORMAT_RGBA8
    ];
    frame.rendering.samples = 1;
    frame.rendering.renderTargetScale = 1.0;
    frame.rendering.toneMapping = toneMapping;
    frame.rendering.sharpness = 0;

    // Initialize every built-in effect strictly OFF so LEVEL 0 matches baseline
    frame.ssao.type = pc.SSAOTYPE_NONE;
    frame.bloom.intensity = 0;
    frame.grading.enabled = false;
    frame.colorLUT.enabled = false;
    frame.vignette.enabled = false;
    frame.fringing.enabled = false;
    frame.colorEnhance.enabled = false;
    frame.dof.enabled = false;
    frame.taa.enabled = false;
    frame.volumetricFog.enabled = false;
    frame.debug = null;
    try {
      const filmFinish = new IronDriftFilmFinishEffect(app.graphicsDevice);
      filmFinish.enabled = false;
      frame.addEffect(filmFinish);
      filmFinishRegistry.set(frame, filmFinish);
    } catch (err) {
      console.warn("[RenderPipeline] Film finish effect unavailable:", err);
    }
    frame.enabled = false;
    frame.update();
    return frame;
  } catch (err) {
    console.warn("[RenderPipeline] CameraFrame unavailable; falling back to LDR:", err);
    return null;
  }
}

export function destroyHdrCameraFrame(frame: pc.CameraFrame | null | undefined): void {
  if (!frame) return;
  const filmFinish = filmFinishRegistry.get(frame);
  if (filmFinish) {
    filmFinishRegistry.delete(frame);
    filmFinish.destroy();
  }
  frame.destroy();
}

export function syncCameraFrame(
  frame: pc.CameraFrame | null | undefined,
  config: GraphicsPresetConfig,
  exposure: number,
  toneMapping: number,
  visualFeatures?: VisualFeatureState | null,
  maxShadowDistance?: number,
  primaryLight?: pc.LightComponent | null,
  volumetricKind?: VolumetricSceneKind
): void {
  if (!frame) return;
  const app = frame.cameraComponent.system.app;
  app.scene.exposure = exposure;

  // Low preset bypasses offscreen HDR render target to maximize mobile / SW GPU speed
  const useHdr = config.id !== "low";
  frame.enabled = useHdr;
  if (!useHdr) return;

  frame.rendering.toneMapping = toneMapping;
  // Prefer RGBA16F on Ultra for widest HDR headroom; RG11B10F is faster on High/Medium
  frame.rendering.renderFormats =
    config.id === "ultra"
      ? [pc.PIXELFORMAT_RGBA16F, pc.PIXELFORMAT_RG11B10F, pc.PIXELFORMAT_RGBA8]
      : [pc.PIXELFORMAT_RG11B10F, pc.PIXELFORMAT_RGBA16F, pc.PIXELFORMAT_RGBA8];

  // Reset built-in effects cleanly; each visual feature ID activates its exact pass
  const aoOn =
    Boolean(visualFeatures && isVisualFeatureEnabled(visualFeatures, 4)) &&
    (config.id === "high" || config.id === "ultra");
  if (aoOn) {
    const isGarage = Boolean(maxShadowDistance && maxShadowDistance <= 32);
    // SSAOTYPE_LIGHTING darkens ONLY sky/ambient light — never direct sun, lamps, or glows.
    frame.ssao.type = pc.SSAOTYPE_LIGHTING;
    frame.ssao.blurEnabled = true;
    frame.ssao.randomize = false;
    frame.ssao.intensity = isGarage ? 0.78 : 0.78;
    frame.ssao.radius = isGarage ? 0.9 : 1.95;
    frame.ssao.power = isGarage ? 2.5 : 2.65;
    frame.ssao.minAngle = isGarage ? 10 : 12;
    frame.ssao.samples = config.id === "ultra" ? 16 : 12;
    frame.ssao.scale = config.id === "ultra" ? 1.0 : 0.5;
  } else {
    frame.ssao.type = pc.SSAOTYPE_NONE;
  }

  const bloomOn = Boolean(visualFeatures && isVisualFeatureEnabled(visualFeatures, 6));
  if (bloomOn) {
    const isGarage = Boolean(maxShadowDistance && maxShadowDistance <= 32);
    const kind = volumetricKind ?? (isGarage ? "garage" : "foundry_pit");
    // Calibrated cinema-grade selective HDR bloom per biome:
    // Threshold sits just above sunlit concrete/sand/walls so daylight stays razor crisp,
    // while true emitters (boost pads, hazard bands, beacons, lit skyline windows, fire,
    // headlights, taillights & gunfire) radiate lush tight optical halation.
    const biomeIntensity =
      kind === "neon_district"
        ? 1.24
        : kind === "foundry_pit"
          ? 1.08
          : kind === "frostbite"
            ? 0.96
            : kind === "dust_devil"
              ? 0.88
              : 1.0;
    const baseIntensity =
      config.id === "ultra" ? 0.132 : config.id === "high" ? 0.108 : 0.074;
    frame.bloom.intensity = baseIntensity * biomeIntensity;
    frame.bloom.threshold = isGarage ? 1.22 : kind === "neon_district" ? 1.05 : 1.14;
    frame.bloom.blurLevel = config.id === "ultra" ? 12 : config.id === "high" ? 10 : 8;
    frame.bloom.highQuality = config.id === "ultra" || config.id === "high";
  } else {
    frame.bloom.intensity = 0;
  }

  const level10On = Boolean(visualFeatures && isVisualFeatureEnabled(visualFeatures, 10));
  const sceneKind: VolumetricSceneKind =
    volumetricKind ?? (maxShadowDistance && maxShadowDistance <= 32 ? "garage" : "foundry_pit");
  const filmFinish = filmFinishRegistry.get(frame);

  if (level10On) {
    const gp = getBiomeGradingProfile(sceneKind);
    frame.grading.enabled = true;
    frame.grading.brightness = gp.brightness;
    frame.grading.contrast = gp.contrast;
    frame.grading.saturation = gp.saturation;
    frame.grading.tint.set(gp.tintRgb[0], gp.tintRgb[1], gp.tintRgb[2]);

    frame.vignette.enabled = true;
    frame.vignette.inner = gp.vignetteInner;
    frame.vignette.outer = gp.vignetteOuter;
    frame.vignette.curvature = gp.vignetteCurvature;
    frame.vignette.intensity =
      config.id === "medium" ? gp.vignetteIntensity * 0.75 : gp.vignetteIntensity;
    frame.vignette.color.set(
      gp.vignetteColorRgb[0],
      gp.vignetteColorRgb[1],
      gp.vignetteColorRgb[2]
    );

    const opticalMicroFringe = config.id === "high" || config.id === "ultra";
    frame.fringing.enabled = opticalMicroFringe;
    frame.fringing.intensity = opticalMicroFringe ? gp.fringingIntensity : 0;

    if (filmFinish) {
      filmFinish.enabled = true;
      filmFinish.splitShadow[0] = gp.splitShadowRgb[0];
      filmFinish.splitShadow[1] = gp.splitShadowRgb[1];
      filmFinish.splitShadow[2] = gp.splitShadowRgb[2];
      filmFinish.splitHighlight[0] = gp.splitHighlightRgb[0];
      filmFinish.splitHighlight[1] = gp.splitHighlightRgb[1];
      filmFinish.splitHighlight[2] = gp.splitHighlightRgb[2];
      filmFinish.splitStrength =
        config.id === "medium" ? gp.splitStrength * 0.65 : gp.splitStrength;
      filmFinish.grainStrength =
        config.id === "ultra"
          ? gp.grainStrength
          : config.id === "high"
            ? gp.grainStrength * 0.85
            : 0;
    }
  } else {
    frame.grading.enabled = false;
    frame.vignette.enabled = false;
    frame.vignette.intensity = 0;
    frame.fringing.enabled = false;
    frame.fringing.intensity = 0;
    if (filmFinish) {
      filmFinish.enabled = false;
      filmFinish.splitStrength = 0;
      filmFinish.grainStrength = 0;
    }
  }

  const volOn =
    Boolean(visualFeatures && isVisualFeatureEnabled(visualFeatures, 7)) &&
    (config.id === "high" || config.id === "ultra") &&
    Boolean(primaryLight && primaryLight.castShadows);
  if (volOn && primaryLight) {
    const vp = getVolumetricFogProfile(
      volumetricKind ?? (maxShadowDistance && maxShadowDistance <= 32 ? "garage" : "foundry_pit")
    );
    frame.volumetricFog.enabled = true;
    frame.volumetricFog.light = primaryLight;
    frame.volumetricFog.tint.set(vp.tintRgb[0], vp.tintRgb[1], vp.tintRgb[2]);
    frame.volumetricFog.ambientColor.set(vp.ambientRgb[0], vp.ambientRgb[1], vp.ambientRgb[2]);
    frame.volumetricFog.density = vp.density;
    frame.volumetricFog.heightBase = vp.heightBase;
    frame.volumetricFog.heightFalloff = vp.heightFalloff;
    frame.volumetricFog.extinction = vp.extinction;
    frame.volumetricFog.anisotropy = vp.anisotropy;
    frame.volumetricFog.intensity = vp.intensity;
    frame.volumetricFog.ambientIntensity = vp.ambientIntensity;
    frame.volumetricFog.maxDistance = vp.maxDistance;
    frame.volumetricFog.steps = config.id === "ultra" ? 28 : 18;
    frame.volumetricFog.scale = 0.5;
  } else {
    frame.volumetricFog.enabled = false;
    frame.volumetricFog.light = null;
  }

  frame.debug = null;

  if (visualFeatures && typeof window !== "undefined") {
    const debugParam = new URLSearchParams(window.location.search).get("debug");
    if (
      debugParam === "ssao" ||
      debugParam === "bloom" ||
      debugParam === "depth" ||
      debugParam === "vignette" ||
      debugParam === "scene"
    ) {
      frame.debug = debugParam;
    }
    console.debug(
      `[RenderPipeline] HDR CameraFrame active (${config.id}, ${formatVisualFeatureSummary(visualFeatures)})`
    );
  }

  frame.update();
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

  const level10On = Boolean(
    options.visualFeatures && isVisualFeatureEnabled(options.visualFeatures, 10)
  );
  const sceneKind: VolumetricSceneKind =
    options.volumetricKind ??
    (options.maxShadowDistance && options.maxShadowDistance <= 32 ? "garage" : "foundry_pit");
  const resolvedTm = resolveToneMappingForLevel(level10On);
  const toneMapping = options.toneMapping ?? resolvedTm.value;
  const effectiveExposure = level10On
    ? options.exposure * getBiomeGradingProfile(sceneKind).exposureScale
    : options.exposure;
  if (options.camera) {
    configureCameraToneMapping(options.camera, effectiveExposure, toneMapping);
  } else {
    app.scene.exposure = effectiveExposure;
  }

  // Configure shadow light FIRST so VolumetricFogEffect sees `castShadows === true` on frame 1.
  if (options.primaryLight) {
    configurePrimaryShadowLight(options.primaryLight, config, options.maxShadowDistance);
  }

  if (options.cameraFrame) {
    syncCameraFrame(
      options.cameraFrame,
      config,
      effectiveExposure,
      toneMapping,
      options.visualFeatures,
      options.maxShadowDistance,
      options.primaryLight,
      sceneKind
    );
  }

  return config;
}
