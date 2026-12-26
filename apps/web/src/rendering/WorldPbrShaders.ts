import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";

export type WorldPbrSurfaceKind =
  | "floor"
  | "track"
  | "wall"
  | "bunker"
  | "metal"
  | "garageFloor"
  | "vehiclePaint";

export interface WorldPbrConfig {
  readonly kind: WorldPbrSurfaceKind;
  readonly arenaId?: ArenaId;
  readonly macroScale?: number;
  readonly detailScale?: number;
  readonly grimeStrength?: number;
  readonly rustStrength?: number;
  readonly microNormalStrength?: number;
  readonly albedoDarken?: number;
}

/**
 * Pure helper mapping surface + biome into deterministic world-space PBR parameters
 * (safe to unit-test in Node without a WebGL context).
 */
export function resolveWorldPbrParams(config: WorldPbrConfig): {
  macroScale: number;
  detailScale: number;
  grimeStrength: number;
  rustStrength: number;
  microNormalStrength: number;
  albedoDarken: number;
  rippleMode: 0 | 1 | 2; // 0 = grit/steel, 1 = desert sand ripples, 2 = snow sparkle
  stainTint: readonly [number, number, number];
  rustTint: readonly [number, number, number];
} {
  const arena = config.arenaId ?? "foundry_pit";
  const isDesert = arena === "dust_devil";
  const isArctic = arena === "frostbite";
  const isNeon = arena === "neon_district";

  const rippleMode: 0 | 1 | 2 =
    isDesert && (config.kind === "floor" || config.kind === "track")
      ? 1
      : isArctic && (config.kind === "floor" || config.kind === "track")
        ? 2
        : 0;

  const stainTint: readonly [number, number, number] = isDesert
    ? [0.76, 0.56, 0.42]
    : isArctic
      ? [0.76, 0.84, 0.92]
      : isNeon
        ? [0.58, 0.62, 0.72]
        : [0.52, 0.48, 0.44];

  const rustTint: readonly [number, number, number] = isArctic
    ? [0.58, 0.66, 0.72] // frost-oxidized steel
    : isNeon
      ? [0.32, 0.3, 0.34] // wet soot patina
      : [0.42, 0.21, 0.11]; // warm ferric oxide rust

  switch (config.kind) {
    case "floor":
      return {
        macroScale: config.macroScale ?? 0.045,
        detailScale: config.detailScale ?? (isDesert ? 2.2 : 3.4),
        grimeStrength: config.grimeStrength ?? (isDesert ? 0.34 : isArctic ? 0.28 : 0.38),
        rustStrength: config.rustStrength ?? 0.0,
        microNormalStrength: config.microNormalStrength ?? (isDesert ? 0.26 : 0.18),
        albedoDarken: config.albedoDarken ?? (isDesert ? 0.96 : isArctic ? 0.95 : 0.84),
        rippleMode,
        stainTint,
        rustTint
      };
    case "track":
      return {
        macroScale: config.macroScale ?? 0.055,
        detailScale: config.detailScale ?? 2.8,
        grimeStrength: config.grimeStrength ?? 0.3,
        rustStrength: config.rustStrength ?? 0.0,
        microNormalStrength: config.microNormalStrength ?? 0.15,
        albedoDarken: config.albedoDarken ?? (isDesert ? 0.94 : 0.88),
        rippleMode,
        stainTint,
        rustTint
      };
    case "wall":
    case "bunker":
      return {
        macroScale: config.macroScale ?? 0.065,
        detailScale: config.detailScale ?? 2.4,
        grimeStrength: config.grimeStrength ?? 0.42,
        rustStrength: config.rustStrength ?? (isDesert ? 0.08 : 0.18),
        microNormalStrength: config.microNormalStrength ?? (isDesert ? 0.32 : 0.22),
        albedoDarken: config.albedoDarken ?? (isDesert ? 0.96 : 0.9),
        rippleMode: 0,
        stainTint,
        rustTint
      };
    case "metal":
      return {
        macroScale: config.macroScale ?? 0.08,
        detailScale: config.detailScale ?? 3.6,
        grimeStrength: config.grimeStrength ?? 0.28,
        rustStrength: config.rustStrength ?? (isNeon ? 0.22 : isArctic ? 0.26 : 0.36),
        microNormalStrength: config.microNormalStrength ?? 0.16,
        albedoDarken: config.albedoDarken ?? 0.92,
        rippleMode: 0,
        stainTint,
        rustTint
      };
    case "garageFloor":
      return {
        macroScale: config.macroScale ?? 0.14,
        detailScale: config.detailScale ?? 4.2,
        grimeStrength: config.grimeStrength ?? 0.32,
        rustStrength: config.rustStrength ?? 0.0,
        microNormalStrength: config.microNormalStrength ?? 0.12,
        albedoDarken: config.albedoDarken ?? 0.92,
        rippleMode: 0,
        stainTint: [0.44, 0.43, 0.42],
        rustTint
      };
    case "vehiclePaint":
      return {
        macroScale: config.macroScale ?? 0.85,
        detailScale: config.detailScale ?? 5.5,
        grimeStrength: config.grimeStrength ?? 0.24,
        rustStrength: config.rustStrength ?? 0.0,
        microNormalStrength: config.microNormalStrength ?? 0.0,
        albedoDarken: config.albedoDarken ?? 1.0,
        rippleMode: 0,
        stainTint,
        rustTint
      };
  }
}

/**
 * Shared compact GLSL 2D/3D procedural value noise (3 octaves, zero texture lookups).
 * Injected once inside `diffusePS` so `normalMapPS` and `glossPS` reuse it cleanly.
 */
const SHARED_NOISE_GLSL = /* glsl */ `
uniform float uWorldPbrStrength;
uniform float uVehicleBaseY;

float idHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float idNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(idHash21(i + vec2(0.0, 0.0)), idHash21(i + vec2(1.0, 0.0)), u.x),
    mix(idHash21(i + vec2(0.0, 1.0)), idHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float idFbm3(vec2 p) {
  float v = 0.52 * idNoise2(p);
  v += 0.30 * idNoise2(p * 2.13 + vec2(17.4, -9.2));
  v += 0.18 * idNoise2(p * 4.47 + vec2(-11.8, 23.1));
  return v;
}
`;

function injectBeforeLastBrace(chunk: string, injection: string): string {
  const idx = chunk.lastIndexOf("}");
  if (idx < 0) return chunk;
  return `${chunk.slice(0, idx)}\n${injection}\n${chunk.slice(idx)}`;
}

/**
 * Injects LEVEL 2 world-space multi-scale noise breakup, ground-line grime,
 * rust-vs-bare-metal roughness separation, and distance-faded micro-normals
 * directly onto a PlayCanvas 2.25 `StandardMaterial` (per-material chunks only;
 * global engine chunks stay untouched).
 *
 * Returns a setter callback `(enabled: boolean) => void` backed by the
 * `uWorldPbrStrength` uniform so `Alt+1` <-> `Alt+2` switches live with zero
 * shader recompilation hitch.
 */
export function attachWorldPbrShader(
  device: pc.GraphicsDevice,
  material: pc.StandardMaterial,
  config: WorldPbrConfig,
  initialEnabled = true
): (enabled: boolean) => void {
  const p = resolveWorldPbrParams(config);
  const stdChunks = pc.ShaderChunks.get(device, pc.SHADERLANGUAGE_GLSL);
  const baseDiffuse = stdChunks.get("diffusePS") ?? "";
  const baseGloss = stdChunks.get("glossPS") ?? "";
  const baseNormal = stdChunks.get("normalMapPS") ?? "";

  if (!baseDiffuse || !baseGloss || !baseNormal) {
    console.warn("[WorldPbrShaders] PlayCanvas standard chunks missing; skipping injection.");
    return () => {};
  }

  const isWallLike = config.kind === "wall" || config.kind === "bunker";
  const isMetal = config.kind === "metal";
  const isGarage = config.kind === "garageFloor";
  const isCar = config.kind === "vehiclePaint";

  const coordExpr = isWallLike
    ? "vec2(vPositionW.x + vPositionW.z, vPositionW.y * 1.35)"
    : "vPositionW.xz";

  const diffuseInject = isCar
    ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    float hRel = max(0.0, vPositionW.y - uVehicleBaseY);
    float lowerBand = 1.0 - smoothstep(0.18, 0.78, hRel);
    float roadNoise = idFbm3(vPositionW.xz * ${p.detailScale.toFixed(3)} + vec2(vPositionW.y * 2.1, -vPositionW.y * 1.7));
    float grimeMask = lowerBand * smoothstep(0.32, 0.78, roadNoise) * ${p.grimeStrength.toFixed(3)} * uWorldPbrStrength;
    dAlbedo = mix(dAlbedo, dAlbedo * vec3(${p.stainTint[0].toFixed(3)}, ${p.stainTint[1].toFixed(3)}, ${p.stainTint[2].toFixed(3)}), grimeMask);
  }`
    : isGarage
      ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    float nMacro = idFbm3(vPositionW.xz * ${p.macroScale.toFixed(3)});
    float nMicro = idNoise2(vPositionW.xz * ${p.detailScale.toFixed(3)});
    float bayRing = 1.0 - smoothstep(3.2, 7.2, length(vPositionW.xz));
    float wallDist = max(abs(vPositionW.x) / 15.6, abs(vPositionW.z) / 13.5);
    float edgeGrime = smoothstep(0.72, 1.0, wallDist) * 0.34;
    float stain = clamp((smoothstep(0.45, 0.85, nMacro) * 0.38 + bayRing * 0.28 + edgeGrime) * uWorldPbrStrength, 0.0, 0.62);
    float microShift = mix(0.95, 1.05, nMicro);
    dAlbedo *= mix(1.0, ${p.albedoDarken.toFixed(3)}, uWorldPbrStrength) * mix(1.0, microShift, uWorldPbrStrength);
    dAlbedo = mix(dAlbedo, dAlbedo * vec3(${p.stainTint[0].toFixed(3)}, ${p.stainTint[1].toFixed(3)}, ${p.stainTint[2].toFixed(3)}), stain);
  }`
      : isWallLike
        ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    vec2 wp = ${coordExpr};
    float nMacro = idFbm3(wp * ${p.macroScale.toFixed(3)});
    float nStreak = idNoise2(vec2(wp.x * 0.85, wp.y * 0.14));
    float groundSplash = exp(-max(0.0, vPositionW.y) * 0.48) * ${p.grimeStrength.toFixed(3)};
    float topDrip = smoothstep(5.5, 8.0, vPositionW.y) * smoothstep(0.48, 0.86, nStreak) * 0.35;
    float strata = sin(vPositionW.y * 1.45 + nMacro * 4.0) * 0.08;
    float stain = clamp((smoothstep(0.42, 0.82, nMacro) * 0.35 + groundSplash + topDrip) * uWorldPbrStrength, 0.0, 0.65);
    dAlbedo *= mix(1.0, ${p.albedoDarken.toFixed(3)} + strata, uWorldPbrStrength);
    dAlbedo = mix(dAlbedo, dAlbedo * vec3(${p.stainTint[0].toFixed(3)}, ${p.stainTint[1].toFixed(3)}, ${p.stainTint[2].toFixed(3)}), stain);
    float rust = smoothstep(0.62, 0.88, nMacro) * (0.45 + 0.55 * groundSplash) * ${p.rustStrength.toFixed(3)} * uWorldPbrStrength;
    dAlbedo = mix(dAlbedo, vec3(${p.rustTint[0].toFixed(3)}, ${p.rustTint[1].toFixed(3)}, ${p.rustTint[2].toFixed(3)}), clamp(rust, 0.0, 0.5));
  }`
        : isMetal
          ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    vec2 wp = vPositionW.xz + vPositionW.y * 0.7;
    float nMacro = idFbm3(wp * ${p.macroScale.toFixed(3)});
    float nEdge = idNoise2(wp * 0.92 + vec2(3.7, -8.1));
    float rustMask = smoothstep(0.48, 0.82, nMacro * 0.78 + nEdge * 0.28) * ${p.rustStrength.toFixed(3)} * uWorldPbrStrength;
    dAlbedo *= mix(1.0, ${p.albedoDarken.toFixed(3)}, uWorldPbrStrength);
    dAlbedo = mix(dAlbedo, vec3(${p.rustTint[0].toFixed(3)}, ${p.rustTint[1].toFixed(3)}, ${p.rustTint[2].toFixed(3)}), clamp(rustMask, 0.0, 0.58));
  }`
          : /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    vec2 wp = vPositionW.xz;
    float nMacro = idFbm3(wp * ${p.macroScale.toFixed(3)});
    float nMid = idNoise2(wp * ${(p.macroScale * 3.8).toFixed(3)} + vec2(12.3, -4.7));
    float rDist = length(wp);
    float laneBand = exp(-pow((rDist - 36.0) / 11.0, 2.0)) * 0.26;
    float oilPatch = smoothstep(0.56, 0.84, nMacro) * ${p.grimeStrength.toFixed(3)};
    float grit = mix(0.91, 1.07, nMid);
    float darkenMask = clamp((oilPatch + laneBand) * uWorldPbrStrength, 0.0, 0.62);
    dAlbedo *= mix(1.0, ${p.albedoDarken.toFixed(3)}, uWorldPbrStrength) * mix(1.0, grit, uWorldPbrStrength);
    dAlbedo = mix(dAlbedo, dAlbedo * vec3(${p.stainTint[0].toFixed(3)}, ${p.stainTint[1].toFixed(3)}, ${p.stainTint[2].toFixed(3)}), darkenMask);
  }`;

  const glossInject = isCar
    ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    float hRelG = max(0.0, vPositionW.y - uVehicleBaseY);
    float lowerG = 1.0 - smoothstep(0.18, 0.72, hRelG);
    float dustG = idNoise2(vPositionW.xz * ${p.detailScale.toFixed(3)});
    dGlossiness = mix(dGlossiness, max(0.22, dGlossiness * 0.48), lowerG * smoothstep(0.35, 0.78, dustG) * uWorldPbrStrength);
  }`
    : isMetal
      ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    vec2 wpG = vPositionW.xz + vPositionW.y * 0.7;
    float nRustG = idFbm3(wpG * ${p.macroScale.toFixed(3)});
    float rustRough = smoothstep(0.48, 0.82, nRustG) * ${p.rustStrength.toFixed(3)} * uWorldPbrStrength;
    // Bare clean steel stays reflective; rust patches turn dull & matte
    dGlossiness = mix(dGlossiness, 0.16, clamp(rustRough * 1.45, 0.0, 0.92));
  }`
      : isWallLike
        ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    float nG = idFbm3(${coordExpr} * ${p.macroScale.toFixed(3)});
    dGlossiness = clamp(mix(dGlossiness, dGlossiness * mix(0.75, 1.15, 1.0 - nG), uWorldPbrStrength), 0.04, 0.95);
  }`
        : /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    float nG = idFbm3(vPositionW.xz * ${p.macroScale.toFixed(3)});
    float wetPatch = smoothstep(0.58, 0.86, nG) * 0.18 * uWorldPbrStrength;
    dGlossiness = clamp(dGlossiness + wetPatch - 0.04 * uWorldPbrStrength, 0.04, 0.92);
  }`;

  const normalInject =
    p.microNormalStrength > 0.001
      ? /* glsl */ `
  if (uWorldPbrStrength > 0.001) {
    float camDistN = length(vPositionW - view_position);
    float fadeN = smoothstep(58.0, 9.0, camDistN) * ${p.microNormalStrength.toFixed(3)} * uWorldPbrStrength;
    if (fadeN > 0.002) {
      vec2 np = ${coordExpr} * ${p.detailScale.toFixed(3)};
      float epsN = 0.08;
      ${
        p.rippleMode === 1
          ? `float h0 = sin(np.x * 2.8 + idNoise2(np * 0.45) * 4.2) * 0.5 + idNoise2(np * 1.9) * 0.5;
      float hx = sin((np.x + epsN) * 2.8 + idNoise2((np + vec2(epsN, 0.0)) * 0.45) * 4.2) * 0.5 + idNoise2((np + vec2(epsN, 0.0)) * 1.9) * 0.5;
      float hz = sin(np.x * 2.8 + idNoise2((np + vec2(0.0, epsN)) * 0.45) * 4.2) * 0.5 + idNoise2((np + vec2(0.0, epsN)) * 1.9) * 0.5;`
          : p.rippleMode === 2
            ? `float h0 = idNoise2(np * 1.6) * 0.65 + idHash21(floor(np * 6.5)) * 0.35;
      float hx = idNoise2((np + vec2(epsN, 0.0)) * 1.6) * 0.65 + idHash21(floor((np + vec2(epsN, 0.0)) * 6.5)) * 0.35;
      float hz = idNoise2((np + vec2(0.0, epsN)) * 1.6) * 0.65 + idHash21(floor((np + vec2(0.0, epsN)) * 6.5)) * 0.35;`
            : `float h0 = idNoise2(np) * 0.65 + idNoise2(np * 2.9) * 0.35;
      float hx = idNoise2(np + vec2(epsN, 0.0)) * 0.65 + idNoise2((np + vec2(epsN, 0.0)) * 2.9) * 0.35;
      float hz = idNoise2(np + vec2(0.0, epsN)) * 0.65 + idNoise2((np + vec2(0.0, epsN)) * 2.9) * 0.35;`
      }
      vec3 bumpDelta = ${
        isWallLike
          ? "vec3((h0 - hx) * fadeN, (h0 - hz) * fadeN, 0.0)"
          : "vec3((h0 - hx) * fadeN, 0.0, (h0 - hz) * fadeN)"
      };
      dNormalW = normalize(dNormalW + bumpDelta);
    }
  }`
      : "";

  const chunks = material.getShaderChunks(pc.SHADERLANGUAGE_GLSL);
  chunks.set("diffusePS", `${SHARED_NOISE_GLSL}\n${injectBeforeLastBrace(baseDiffuse, diffuseInject)}`);
  chunks.set("glossPS", injectBeforeLastBrace(baseGloss, glossInject));
  if (normalInject) {
    chunks.set("normalMapPS", injectBeforeLastBrace(baseNormal, normalInject));
  }

  material.setParameter("uWorldPbrStrength", initialEnabled ? 1.0 : 0.0);
  material.setParameter("uVehicleBaseY", 0.0);
  material.update();

  return (enabled: boolean): void => {
    material.setParameter("uWorldPbrStrength", enabled ? 1.0 : 0.0);
  };
}
