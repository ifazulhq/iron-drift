import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";

export type VolumetricSceneKind = ArenaId | "garage";

export interface VolumetricFogProfile {
  readonly tintRgb: readonly [number, number, number];
  readonly ambientRgb: readonly [number, number, number];
  readonly density: number;
  readonly heightBase: number;
  readonly heightFalloff: number;
  readonly extinction: number;
  readonly anisotropy: number;
  readonly intensity: number;
  readonly ambientIntensity: number;
  readonly maxDistance: number;
}

/**
 * Biome-tuned PlayCanvas 2.25 `VolumetricFogEffect` profiles.
 * Anisotropy is intentionally capped <= 0.62 so looking directly toward the
 * sun or active furnace glows warmly without washing out to flat white.
 */
export const VOLUMETRIC_FOG_PROFILES: Readonly<Record<VolumetricSceneKind, VolumetricFogProfile>> = {
  foundry_pit: {
    tintRgb: [0.95, 0.72, 0.5],
    ambientRgb: [0.42, 0.5, 0.62],
    density: 0.0055,
    heightBase: 1.5,
    heightFalloff: 0.085,
    extinction: 0.72,
    anisotropy: 0.58,
    intensity: 0.58,
    ambientIntensity: 0.022,
    maxDistance: 185
  },
  neon_district: {
    tintRgb: [0.46, 0.68, 1.0],
    ambientRgb: [0.68, 0.34, 0.85],
    density: 0.0068,
    heightBase: 1.8,
    heightFalloff: 0.075,
    extinction: 0.68,
    anisotropy: 0.54,
    intensity: 0.64,
    ambientIntensity: 0.028,
    maxDistance: 185
  },
  dust_devil: {
    tintRgb: [1.0, 0.76, 0.48],
    ambientRgb: [0.78, 0.62, 0.46],
    density: 0.0072,
    heightBase: 2.0,
    heightFalloff: 0.072,
    extinction: 0.74,
    anisotropy: 0.62,
    intensity: 0.62,
    ambientIntensity: 0.026,
    maxDistance: 190
  },
  frostbite: {
    tintRgb: [0.82, 0.92, 1.0],
    ambientRgb: [0.55, 0.74, 0.92],
    density: 0.006,
    heightBase: 1.6,
    heightFalloff: 0.08,
    extinction: 0.7,
    anisotropy: 0.55,
    intensity: 0.52,
    ambientIntensity: 0.025,
    maxDistance: 185
  },
  garage: {
    tintRgb: [1.0, 0.88, 0.72],
    ambientRgb: [0.52, 0.66, 0.8],
    density: 0.011,
    heightBase: 1.0,
    heightFalloff: 0.14,
    extinction: 0.65,
    anisotropy: 0.52,
    intensity: 0.42,
    ambientIntensity: 0.018,
    maxDistance: 34
  }
} as const;

export function getVolumetricFogProfile(kind: VolumetricSceneKind): VolumetricFogProfile {
  return VOLUMETRIC_FOG_PROFILES[kind];
}

/**
 * Generates a smooth vertical fade alpha texture for soft volumetric light beam
 * cones (dense near lamp emitter, softly dissolving to 0 at beam end & edges).
 */
export function makeSoftBeamConeTexture(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Cone UV runs v=0 at wide end -> v=1 at apex (source)
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, "rgba(255,255,255,0.62)");
    grad.addColorStop(0.28, "rgba(255,255,255,0.28)");
    grad.addColorStop(0.72, "rgba(255,255,255,0.08)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
  }
  const tex = new pc.Texture(device, {
    width: 64,
    height: 128,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_REPEAT;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}
