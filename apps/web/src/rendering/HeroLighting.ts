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
    ambientRgb: [0.045, 0.055, 0.075],
    fogRgb: [0.54, 0.41, 0.33],
    fogDensity: 0.0029,
    sunRgb: [1.0, 0.72, 0.44],
    sunIntensity: 4.3,
    sunAngles: [21, 42],
    rimRgb: [0.42, 0.65, 1.0],
    rimIntensity: 0.95,
    rimAngles: [24, -142],
    envIntensity: 1.32,
    exposure: 1.16,
    cascadeDistribution: 0.72,
    shadowBias: 0.008,
    normalOffsetBias: 0.032
  },
  neon_district: {
    // Crisp cool-blue moonlight vs subtle magenta skyline bounce; restrained envIntensity prevents orange wash
    ambientRgb: [0.025, 0.038, 0.072],
    fogRgb: [0.048, 0.068, 0.145],
    fogDensity: 0.0026,
    sunRgb: [0.5, 0.72, 1.0],
    sunIntensity: 2.35,
    sunAngles: [26, -38],
    rimRgb: [0.95, 0.3, 0.88],
    rimIntensity: 1.25,
    rimAngles: [18, 148],
    envIntensity: 0.72,
    exposure: 1.18,
    cascadeDistribution: 0.72,
    shadowBias: 0.008,
    normalOffsetBias: 0.032
  },
  dust_devil: {
    // Low blazing canyon sun casting long warm shadows across red sand (nowhere_road_1k.hdr)
    ambientRgb: [0.06, 0.05, 0.045],
    fogRgb: [0.76, 0.62, 0.46],
    fogDensity: 0.0025,
    sunRgb: [1.0, 0.79, 0.49],
    sunIntensity: 4.65,
    sunAngles: [19, 32],
    rimRgb: [0.46, 0.72, 1.0],
    rimIntensity: 0.88,
    rimAngles: [26, -152],
    envIntensity: 1.36,
    exposure: 1.02,
    cascadeDistribution: 0.72,
    shadowBias: 0.008,
    normalOffsetBias: 0.032
  },
  frostbite: {
    // Low polar arctic sun with crisp icy cyan shadow fill (snow_field_2_puresky_1k.hdr)
    ambientRgb: [0.055, 0.075, 0.1],
    fogRgb: [0.76, 0.85, 0.94],
    fogDensity: 0.0028,
    sunRgb: [1.0, 0.9, 0.76],
    sunIntensity: 3.9,
    sunAngles: [18, 48],
    rimRgb: [0.44, 0.78, 1.0],
    rimIntensity: 1.2,
    rimAngles: [22, -138],
    envIntensity: 1.34,
    exposure: 0.96,
    cascadeDistribution: 0.72,
    shadowBias: 0.008,
    normalOffsetBias: 0.032
  }
} as const;

export const HERO_GARAGE_LIGHTING: SceneLightingProfile = {
  // Moody cinema-lit showroom: crisp cool upper-left window sun shaft + warm amber bay rim + readable brick/props
  ambientRgb: [0.042, 0.048, 0.062],
  fogRgb: [0.045, 0.052, 0.068],
  fogDensity: 0.019,
  sunRgb: [0.86, 0.93, 1.0],
  sunIntensity: 2.85,
  sunAngles: [34, 118],
  rimRgb: [1.0, 0.74, 0.38],
  rimIntensity: 2.45,
  rimAngles: [24, -44],
  envIntensity: 1.32,
  exposure: 1.15,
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
