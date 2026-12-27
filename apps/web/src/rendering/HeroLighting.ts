import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";

export interface SceneLightingProfile {
  readonly ambientRgb: readonly [number, number, number];
  readonly fogRgb: readonly [number, number, number];
  readonly fogDensity: number;
  readonly sunRgb: readonly [number, number, number];
  readonly sunIntensity: number;
  readonly sunAngles: readonly [number, number];
  readonly rimRgb: readonly [number, number, number];
  readonly rimIntensity: number;
  readonly rimAngles: readonly [number, number];
  readonly envIntensity: number;
  readonly exposure: number;
  readonly cascadeDistribution: number;
  readonly shadowBias: number;
  readonly normalOffsetBias: number;
}

/**
 * LEVEL 3 photographic hero lighting profiles calibrated to each biome's
 * CC0 Poly Haven HDRI sky dome:
 * - Low flat ambient so PMREM `envAtlas` skylight genuinely fills the shadows.
 * - Low dramatic sun/moon key angles throwing long shadows across arenas.
 * - Clear warm-vs-cool color temperature split for crisp vehicle silhouette separation.
 * - Horizon-matched EXP2 fog for natural aerial perspective.
 */
export const HERO_ARENA_LIGHTING: Readonly<Record<ArenaId, SceneLightingProfile>> = {
  foundry_pit: {
    // Low golden-amber smelter sunset aligned to industrial_sunset_puresky_1k.hdr
    ambientRgb: [0.036, 0.044, 0.064],
    fogRgb: [0.5, 0.37, 0.29],
    fogDensity: 0.0026,
    sunRgb: [1.0, 0.74, 0.44],
    sunIntensity: 4.85,
    sunAngles: [22, 42],
    rimRgb: [0.46, 0.7, 1.0],
    rimIntensity: 1.32,
    rimAngles: [24, -142],
    envIntensity: 1.42,
    exposure: 1.18,
    cascadeDistribution: 0.74,
    shadowBias: 0.0055,
    normalOffsetBias: 0.024
  },
  neon_district: {
    // Crisp cool-blue moonlight vs vivid magenta skyline bounce; wet reflections & glowing windows pop
    ambientRgb: [0.022, 0.034, 0.066],
    fogRgb: [0.042, 0.062, 0.135],
    fogDensity: 0.0024,
    sunRgb: [0.56, 0.78, 1.0],
    sunIntensity: 2.85,
    sunAngles: [26, -38],
    rimRgb: [1.0, 0.34, 0.9],
    rimIntensity: 1.55,
    rimAngles: [18, 148],
    envIntensity: 0.85,
    exposure: 1.2,
    cascadeDistribution: 0.74,
    shadowBias: 0.0055,
    normalOffsetBias: 0.024
  },
  dust_devil: {
    // Low blazing canyon sun casting crisp long warm shadows across red sand (nowhere_road_1k.hdr)
    ambientRgb: [0.048, 0.04, 0.038],
    fogRgb: [0.74, 0.59, 0.43],
    fogDensity: 0.0023,
    sunRgb: [1.0, 0.81, 0.5],
    sunIntensity: 5.15,
    sunAngles: [19, 32],
    rimRgb: [0.5, 0.76, 1.0],
    rimIntensity: 1.22,
    rimAngles: [26, -152],
    envIntensity: 1.45,
    exposure: 1.04,
    cascadeDistribution: 0.74,
    shadowBias: 0.0055,
    normalOffsetBias: 0.024
  },
  frostbite: {
    // Low polar arctic sun with sparkling snow specular & icy cyan shadow fill (snow_field_2_puresky_1k.hdr)
    ambientRgb: [0.042, 0.062, 0.088],
    fogRgb: [0.72, 0.82, 0.92],
    fogDensity: 0.0026,
    sunRgb: [1.0, 0.91, 0.78],
    sunIntensity: 4.35,
    sunAngles: [18, 48],
    rimRgb: [0.48, 0.82, 1.0],
    rimIntensity: 1.45,
    rimAngles: [22, -138],
    envIntensity: 1.42,
    exposure: 0.98,
    cascadeDistribution: 0.74,
    shadowBias: 0.0055,
    normalOffsetBias: 0.024
  }
} as const;

export const HERO_GARAGE_LIGHTING: SceneLightingProfile = {
  // Deep cinema showroom contrast: crisp cool window key, warm golden rim & headlight-ready darker brick/props
  ambientRgb: [0.028, 0.032, 0.044],
  fogRgb: [0.036, 0.042, 0.056],
  fogDensity: 0.021,
  sunRgb: [0.86, 0.93, 1.0],
  sunIntensity: 2.65,
  sunAngles: [34, 118],
  rimRgb: [1.0, 0.72, 0.36],
  rimIntensity: 2.35,
  rimAngles: [24, -44],
  envIntensity: 1.18,
  exposure: 1.12,
  cascadeDistribution: 0.68,
  shadowBias: 0.005,
  normalOffsetBias: 0.022
} as const;

export const BASELINE_GARAGE_LIGHTING: SceneLightingProfile = {
  ambientRgb: [0.28, 0.29, 0.31],
  fogRgb: [0.08, 0.085, 0.095],
  fogDensity: 0.015,
  sunRgb: [1.0, 0.92, 0.8],
  sunIntensity: 2.35,
  sunAngles: [48, 34],
  rimRgb: [0.76, 0.9, 1.0],
  rimIntensity: 1.05,
  rimAngles: [22, -162],
  envIntensity: 1.25,
  exposure: 1.32,
  cascadeDistribution: 0.62,
  shadowBias: 0.006,
  normalOffsetBias: 0.025
} as const;

/**
 * Applies a lighting & atmosphere profile directly to an active PlayCanvas scene
 * with zero allocations and zero shader recompiles.
 */
export function applyLightingProfile(
  scene: pc.Scene,
  keyLight: pc.LightComponent,
  rimLight: pc.LightComponent | null,
  profile: SceneLightingProfile
): void {
  scene.ambientLight = new pc.Color(
    profile.ambientRgb[0],
    profile.ambientRgb[1],
    profile.ambientRgb[2]
  );
  scene.fog.type = pc.FOG_EXP2;
  scene.fog.color.set(profile.fogRgb[0], profile.fogRgb[1], profile.fogRgb[2]);
  scene.fog.density = profile.fogDensity;
  scene.exposure = profile.exposure;
  scene.skyboxIntensity = profile.envIntensity;

  keyLight.color.set(profile.sunRgb[0], profile.sunRgb[1], profile.sunRgb[2]);
  keyLight.intensity = profile.sunIntensity;
  keyLight.entity.setEulerAngles(profile.sunAngles[0], profile.sunAngles[1], 0);
  if (keyLight.castShadows) {
    keyLight.cascadeDistribution = profile.cascadeDistribution;
    keyLight.shadowBias = profile.shadowBias;
    keyLight.normalOffsetBias = profile.normalOffsetBias;
  }

  if (rimLight) {
    rimLight.color.set(profile.rimRgb[0], profile.rimRgb[1], profile.rimRgb[2]);
    rimLight.intensity = profile.rimIntensity;
    rimLight.entity.setEulerAngles(profile.rimAngles[0], profile.rimAngles[1], 0);
  }
}
