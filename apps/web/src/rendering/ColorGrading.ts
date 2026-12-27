import * as pc from "playcanvas";
import type { VolumetricSceneKind } from "./VolumetricAtmosphere";

export type ToneMappingMode = "agx" | "aces2";

export interface ResolvedToneMapping {
  readonly mode: ToneMappingMode;
  readonly value: number;
}

export interface BiomeGradingProfile {
  readonly exposureScale: number;
  readonly brightness: number;
  readonly contrast: number;
  readonly saturation: number;
  readonly tintRgb: readonly [number, number, number];
  readonly splitShadowRgb: readonly [number, number, number];
  readonly splitHighlightRgb: readonly [number, number, number];
  readonly splitStrength: number;
  readonly vignetteIntensity: number;
  readonly vignetteInner: number;
  readonly vignetteOuter: number;
  readonly vignetteCurvature: number;
  readonly vignetteColorRgb: readonly [number, number, number];
  readonly fringingIntensity: number;
  readonly grainStrength: number;
}

const GRADING_PROFILES: Readonly<Record<VolumetricSceneKind, BiomeGradingProfile>> = {
  foundry_pit: {
    // Cool steel-slate shadows vs warm smelter amber highlights; keeps flame hues crimson->orange->yellow->white
    exposureScale: 1.05,
    brightness: 1.01,
    contrast: 1.03,
    saturation: 0.96,
    tintRgb: [1.01, 1.0, 0.99],
    splitShadowRgb: [-0.14, -0.02, 0.14],
    splitHighlightRgb: [0.16, 0.05, -0.1],
    splitStrength: 0.095,
    vignetteIntensity: 0.21,
    vignetteInner: 0.62,
    vignetteOuter: 1.36,
    vignetteCurvature: 0.72,
    vignetteColorRgb: [0.04, 0.03, 0.025],
    fringingIntensity: 0.65,
    grainStrength: 0.014
  },
  neon_district: {
    // Deep cyber teal shadows vs restrained magenta-amber highlights; preserves ~54% dark skyscrapers
    exposureScale: 1.06,
    brightness: 1.02,
    contrast: 1.04,
    saturation: 1.02,
    tintRgb: [0.99, 1.0, 1.02],
    splitShadowRgb: [-0.12, 0.02, 0.18],
    splitHighlightRgb: [0.11, 0.03, 0.08],
    splitStrength: 0.1,
    vignetteIntensity: 0.23,
    vignetteInner: 0.6,
    vignetteOuter: 1.34,
    vignetteCurvature: 0.74,
    vignetteColorRgb: [0.015, 0.025, 0.05],
    fringingIntensity: 0.7,
    grainStrength: 0.015
  },
  dust_devil: {
    // Muted canyon slate shadows vs sun-bleached terracotta gold highlights
    exposureScale: 1.02,
    brightness: 1.0,
    contrast: 1.02,
    saturation: 0.95,
    tintRgb: [1.02, 1.0, 0.97],
    splitShadowRgb: [-0.08, -0.02, 0.09],
    splitHighlightRgb: [0.17, 0.08, -0.08],
    splitStrength: 0.085,
    vignetteIntensity: 0.19,
    vignetteInner: 0.64,
    vignetteOuter: 1.38,
    vignetteCurvature: 0.7,
    vignetteColorRgb: [0.05, 0.03, 0.018],
    fringingIntensity: 0.6,
    grainStrength: 0.013
  },
  frostbite: {
    // Crisp glacial-blue shadows vs silver-ivory highlights
    exposureScale: 1.01,
    brightness: 1.0,
    contrast: 1.02,
    saturation: 0.93,
    tintRgb: [0.98, 1.0, 1.02],
    splitShadowRgb: [-0.11, 0.01, 0.16],
    splitHighlightRgb: [0.06, 0.08, 0.11],
    splitStrength: 0.08,
    vignetteIntensity: 0.18,
    vignetteInner: 0.65,
    vignetteOuter: 1.4,
    vignetteCurvature: 0.72,
    vignetteColorRgb: [0.025, 0.045, 0.075],
    fringingIntensity: 0.55,
    grainStrength: 0.011
  },
  garage: {
    // Moody cinema contrast matching the reference: cool slate shadows + warm amber turntable highlights
    exposureScale: 1.02,
    brightness: 0.99,
    contrast: 1.045,
    saturation: 1.02,
    tintRgb: [1.0, 1.0, 1.0],
    splitShadowRgb: [-0.11, -0.02, 0.13],
    splitHighlightRgb: [0.16, 0.06, -0.06],
    splitStrength: 0.095,
    vignetteIntensity: 0.24,
    vignetteInner: 0.58,
    vignetteOuter: 1.32,
    vignetteCurvature: 0.72,
    vignetteColorRgb: [0.015, 0.018, 0.026],
    fringingIntensity: 0.55,
    grainStrength: 0.012
  }
} as const;

export function getBiomeGradingProfile(kind: VolumetricSceneKind): BiomeGradingProfile {
  return GRADING_PROFILES[kind];
}

/**
 * Resolves final tone mapping mode for LEVEL 10 with `?tonemap=aces2|agx`
 * A/B comparison override. Defaults to `TONEMAP_AGX_PUNCHY` when LEVEL 10
 * is enabled (preserves flame/brake/sand hues without bleaching), or
 * `TONEMAP_ACES2` at LEVEL 0..9.
 */
export function resolveToneMappingForLevel(
  level10Enabled: boolean,
  search?: string
): ResolvedToneMapping {
  const rawSearch =
    search ?? (typeof window !== "undefined" ? window.location.search : "");
  const normalized = rawSearch.startsWith("?") ? rawSearch.slice(1) : rawSearch;
  const param = new URLSearchParams(normalized).get("tonemap")?.trim().toLowerCase();

  if (param === "aces2") {
    return { mode: "aces2", value: pc.TONEMAP_ACES2 };
  }
  if (param === "agx") {
    return { mode: "agx", value: pc.TONEMAP_AGX_PUNCHY };
  }
  return level10Enabled
    ? { mode: "agx", value: pc.TONEMAP_AGX_PUNCHY }
    : { mode: "aces2", value: pc.TONEMAP_ACES2 };
}

const FILM_FINISH_GLSL = /* glsl */ `
uniform vec3 uSplitShadow;
uniform vec3 uSplitHighlight;
uniform float uSplitStrength;
uniform float uGrainStrength;
uniform float uGrainTime;

float idFilmHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 applyIronDriftFilmFinish(vec3 color, vec2 uv) {
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  // Split-toning hits deep-mid shadows and upper highlights while protecting vehicle paint midtones.
  float shadowMask = (1.0 - smoothstep(0.02, 0.42, luma)) * smoothstep(0.0, 0.05, luma);
  float highMask = smoothstep(0.48, 0.96, luma);
  vec3 outCol = color + (uSplitShadow * shadowMask + uSplitHighlight * highMask) * uSplitStrength;

  // Fine animated luminance-weighted film grain (prevents 8-bit banding inside vignette/fog).
  float n = idFilmHash12(floor(gl_FragCoord.xy) + vec2(uGrainTime * 37.0, uGrainTime * 19.0)) - 0.5;
  float midWeight = 4.0 * clamp(luma, 0.0, 1.0) * (1.0 - clamp(luma, 0.0, 1.0));
  float grainMask = clamp(0.22 + 0.78 * midWeight, 0.0, 1.0);
  outCol += vec3(n * uGrainStrength * grainMask);

  return max(vec3(0.0), outCol);
}
`;

/**
 * LEVEL 10 — Custom PlayCanvas 2.25 `CameraFrameEffect` running inside `COMPOSESLOT_LDR`
 * (display-referred space, after tone mapping & vignette, zero extra render passes).
 * Combines subtle biome split-toning with animated midtone film grain.
 */
export class IronDriftFilmFinishEffect extends pc.CameraFrameEffect {
  splitShadow = new Float32Array(3);
  splitHighlight = new Float32Array(3);
  splitStrength = 0;
  grainStrength = 0;
  private grainTime = 0;

  constructor(device: pc.GraphicsDevice) {
    super(device, "ironDriftFilmFinish", {
      slot: pc.COMPOSESLOT_LDR,
      glsl: FILM_FINISH_GLSL
    });
    this.enabled = false;
  }

  override get active(): boolean {
    return this.enabled && (this.splitStrength > 0 || this.grainStrength > 0);
  }

  override update(): void {
    this.setUniform("uSplitShadow", this.splitShadow);
    this.setUniform("uSplitHighlight", this.splitHighlight);
    this.setUniform("uSplitStrength", this.splitStrength);
    this.setUniform("uGrainStrength", this.grainStrength);
    this.setUniform("uGrainTime", this.grainTime);
  }

  override frameUpdate(frame: pc.CameraFrameEffectContext): void {
    if (!this.active || this.grainStrength <= 0) return;
    const dt = Math.max(0, Math.min(0.1, frame.dt || 0));
    this.grainTime = (this.grainTime + dt) % 1000;
    this.setUniform("uGrainTime", this.grainTime);
  }
}
