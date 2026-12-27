import * as pc from "playcanvas";
import { FOUNDRY_PIT_LAYOUT, type ArenaId } from "@iron-drift/shared";

export interface SpecialtyShaderConfig {
  readonly bannerColorRgb: readonly [number, number, number];
  readonly bannerSssRgb: readonly [number, number, number];
  readonly bannerAccentHex: string;
  readonly bannerCount: number;
  readonly causticsStrength: number;
  readonly rimColorRgb: readonly [number, number, number];
  readonly rimIntensity: number;
  readonly rimPower: number;
}

const SPECIALTY_CONFIGS: Readonly<Record<ArenaId | "garage", SpecialtyShaderConfig>> = {
  foundry_pit: {
    bannerColorRgb: [0.58, 0.22, 0.12],
    bannerSssRgb: [1.0, 0.44, 0.1],
    bannerAccentHex: "#E87532",
    bannerCount: 6,
    causticsStrength: 0.0,
    rimColorRgb: [1.0, 0.68, 0.36],
    rimIntensity: 0.82,
    rimPower: 3.8
  },
  neon_district: {
    bannerColorRgb: [0.16, 0.32, 0.48],
    bannerSssRgb: [0.22, 0.86, 1.0],
    bannerAccentHex: "#39B9D8",
    bannerCount: 6,
    causticsStrength: 0.62,
    rimColorRgb: [0.42, 0.85, 1.0],
    rimIntensity: 0.92,
    rimPower: 3.5
  },
  dust_devil: {
    bannerColorRgb: [0.66, 0.42, 0.22],
    bannerSssRgb: [1.0, 0.62, 0.22],
    bannerAccentHex: "#F4B942",
    bannerCount: 6,
    causticsStrength: 0.0,
    rimColorRgb: [1.0, 0.74, 0.42],
    rimIntensity: 0.78,
    rimPower: 3.9
  },
  frostbite: {
    bannerColorRgb: [0.34, 0.5, 0.64],
    bannerSssRgb: [0.58, 0.92, 1.0],
    bannerAccentHex: "#7CE0FF",
    bannerCount: 6,
    causticsStrength: 0.52,
    rimColorRgb: [0.68, 0.92, 1.0],
    rimIntensity: 0.86,
    rimPower: 3.6
  },
  garage: {
    bannerColorRgb: [0.4, 0.2, 0.12],
    bannerSssRgb: [1.0, 0.5, 0.18],
    bannerAccentHex: "#E87532",
    bannerCount: 0,
    causticsStrength: 0.0,
    rimColorRgb: [0.85, 0.9, 1.0],
    rimIntensity: 0.52,
    rimPower: 4.0
  }
} as const;

export function getSpecialtyShaderConfig(
  kind: ArenaId | "garage"
): SpecialtyShaderConfig {
  return SPECIALTY_CONFIGS[kind];
}

function injectBeforeLastBrace(chunk: string, injection: string): string {
  const idx = chunk.lastIndexOf("}");
  if (idx < 0) return chunk;
  return `${chunk.slice(0, idx)}\n${injection}\n${chunk.slice(idx)}`;
}

/**
 * LEVEL 8 — Per-material Combat Fresnel Rim Light injected into `emissivePS`.
 * Leaves front-facing paint completely untouched while tracing thin warm/biome
 * edge silhouettes — strongest when the car stands between the camera and sun
 * so every opponent remains razor-readable in chaotic 6-player arena brawls.
 */
export function attachFresnelRimShader(
  device: pc.GraphicsDevice,
  material: pc.StandardMaterial,
  colorRgb: readonly [number, number, number],
  rimIntensity = 0.82,
  rimPower = 3.8,
  initialEnabled = true
): (enabled: boolean) => void {
  const stdChunks = pc.ShaderChunks.get(device, pc.SHADERLANGUAGE_GLSL);
  const baseEmissive = stdChunks.get("emissivePS") ?? "";
  if (!baseEmissive) return () => {};

  const uniforms = /* glsl */ `
uniform float uFresnelRimStrength;
uniform vec3 uFresnelRimColor;
uniform vec3 uRimSunDir;
`;

  const injection = /* glsl */ `
  if (uFresnelRimStrength > 0.001) {
    vec3 rimV = normalize(view_position - vPositionW);
    float rimNdv = clamp(dot(normalize(dNormalW), rimV), 0.0, 1.0);
    float rimEdge = pow(1.0 - rimNdv, ${rimPower.toFixed(2)});
    float backLit = 0.34 + 0.66 * pow(clamp(dot(rimV, -normalize(uRimSunDir)), 0.0, 1.0), 2.0);
    dEmission += uFresnelRimColor * (rimEdge * backLit * uFresnelRimStrength);
  }`;

  const chunks = material.getShaderChunks(pc.SHADERLANGUAGE_GLSL);
  chunks.set("emissivePS", `${uniforms}\n${injectBeforeLastBrace(baseEmissive, injection)}`);

  material.setParameter("uFresnelRimStrength", initialEnabled ? rimIntensity : 0.0);
  material.setParameter(
    "uFresnelRimColor",
    new Float32Array([colorRgb[0], colorRgb[1], colorRgb[2]])
  );
  material.setParameter("uRimSunDir", new Float32Array([-0.55, -0.35, -0.75]));
  material.update();

  return (enabled: boolean): void => {
    material.setParameter("uFresnelRimStrength", enabled ? rimIntensity : 0.0);
  };
}

const BANNER_VS = /* glsl */ `
attribute vec3 aPosition;
attribute vec2 aUv0;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main(void) {
  vUv = aUv0;
  // Pin top edge (aUv0.y == 1.0) to gantry rod; free lower cloth ripples in wind
  float droop = clamp(1.0 - aUv0.y, 0.0, 1.0);
  float gust = sin(uTime * 2.6 + uPhase + aUv0.x * 3.8 + droop * 4.4) * 0.24 * droop;
  float flutter = cos(uTime * 6.4 + uPhase * 1.7 + aUv0.x * 9.5 + droop * 8.2) * 0.065 * droop * droop;
  vec3 pos = aPosition;
  pos.z += gust + flutter;
  vec4 wp = matrix_model * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(matrix_model) * vec3(0.0, 0.0, 1.0));
  gl_Position = matrix_viewProjection * wp;
}
`;

const BANNER_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uBaseColor;
uniform vec3 uSssColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFurnaceGlow;
uniform float uTime;
uniform float uPhase;

float bnHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

void main(void) {
  // Tattered ragged bottom hem & weathered edge holes
  float tearNoise = bnHash(vec2(floor(vUv.x * 18.0) + uPhase, 1.0));
  float hemCutoff = 0.14 * tearNoise + 0.03 * sin(vUv.x * 42.0 + uPhase);
  if (vUv.y < hemCutoff) discard;

  // Faded diagonal warning stripe motif near lower half + woven cross-grain
  float stripe = step(0.5, fract((vUv.x * 4.0 + vUv.y * 1.4)));
  float stripeBand = smoothstep(0.46, 0.44, abs(vUv.y - 0.36) * 2.4);
  float weave = 0.88 + 0.12 * sin(vUv.x * 140.0) * sin(vUv.y * 90.0);
  float wear = 0.78 + 0.22 * bnHash(floor(vUv * vec2(14.0, 18.0)) + uPhase);
  float edgeDark = smoothstep(0.0, 0.12, min(vUv.x, 1.0 - vUv.x)) * (0.72 + 0.28 * vUv.y);

  vec3 fabric = uBaseColor * weave * wear * (0.62 + 0.38 * edgeDark);
  fabric = mix(fabric, fabric * 0.38 + vec3(0.18, 0.14, 0.1), stripeBand * stripe * 0.75);

  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 N = normalize(vWorldNormal);
  if (dot(N, V) < 0.0) N = -N;

  // Direct light wrap + backlit subsurface translucency when sun or furnace sits behind cloth
  float diff = max(0.18, dot(N, -normalize(uSunDir)) * 0.65 + 0.35);
  float backSun = pow(clamp(dot(V, normalize(uSunDir)), 0.0, 1.0), 2.4);
  float sss = backSun * (0.4 + 0.6 * vUv.y) * (0.55 + 0.45 * edgeDark);

  // Subtle upward orange furnace glow flickering across fabric underside during surge
  float underHeat = uFurnaceGlow * clamp(1.0 - vUv.y, 0.0, 1.0) * (0.75 + 0.25 * sin(uTime * 11.0 + uPhase));
  vec3 col = fabric * diff + uSssColor * (sss * 1.45 + underHeat * 1.1);

  float camDist = length(uCameraPos - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.88));

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * LEVEL 8 — Hanging wind-rippled tattered arena warning banners with backlit
 * subsurface scattering (sun + central furnace heat glow). Placed high around
 * perimeter wall gantries so drivable lanes & camera lines remain clear.
 */
export class ArenaSubsurfaceBanners {
  readonly root: pc.Entity;
  private readonly meshes: pc.Mesh[] = [];
  private readonly materials: pc.ShaderMaterial[] = [];
  private readonly tmpCamArr = new Float32Array(3);
  private readonly tmpSunArr = new Float32Array(3);
  private readonly tmpFogArr = new Float32Array(3);
  private animTime = 0;
  private enabled = true;

  constructor(
    app: pc.Application,
    parent: pc.Entity,
    arenaId: ArenaId,
    initialEnabled = true
  ) {
    this.root = new pc.Entity(`sss-banners-${arenaId}`);
    this.root.enabled = initialEnabled;
    this.enabled = initialEnabled;
    parent.addChild(this.root);

    const cfg = getSpecialtyShaderConfig(arenaId);
    if (cfg.bannerCount <= 0) return;

    const dev = app.graphicsDevice;
    // Subdivided vertical cloth plane (top edge vUv.y=1 pinned to gantry, bottom ragged edge billows)
    const segX = 8;
    const segY = 12;
    const vPos = new Float32Array((segX + 1) * (segY + 1) * 3);
    const vUv = new Float32Array((segX + 1) * (segY + 1) * 2);
    const idxArr: number[] = [];
    let pi = 0;
    let ui = 0;
    for (let y = 0; y <= segY; y++) {
      const ty = y / segY;
      for (let x = 0; x <= segX; x++) {
        const tx = x / segX;
        vPos[pi++] = (tx - 0.5) * 4.4;
        vPos[pi++] = (ty - 0.5) * 6.2;
        vPos[pi++] = 0;
        vUv[ui++] = tx;
        vUv[ui++] = ty;
      }
    }
    for (let y = 0; y < segY; y++) {
      for (let x = 0; x < segX; x++) {
        const a = y * (segX + 1) + x;
        const b = a + 1;
        const c = a + (segX + 1);
        const d = c + 1;
        idxArr.push(a, b, d, a, d, c);
      }
    }
    const bannerMesh = new pc.Mesh(dev);
    bannerMesh.setPositions(vPos);
    bannerMesh.setUvs(0, vUv);
    bannerMesh.setIndices(idxArr);
    bannerMesh.update();
    this.meshes.push(bannerMesh);

    const walls = FOUNDRY_PIT_LAYOUT.walls;
    const wallIndices = [0, 1, 2, 4, 5, 6];
    for (let i = 0; i < wallIndices.length; i++) {
      const w = walls[wallIndices[i]!];
      if (!w) continue;
      const mat = new pc.ShaderMaterial({
        uniqueName: `IronDriftSssBanner_${arenaId}_${i}`,
        attributes: {
          aPosition: pc.SEMANTIC_POSITION,
          aUv0: pc.SEMANTIC_TEXCOORD0
        },
        vertexGLSL: BANNER_VS,
        fragmentGLSL: BANNER_FS
      });
      mat.cull = pc.CULLFACE_NONE;
      mat.setParameter("uTime", 0);
      mat.setParameter("uPhase", i * 1.37);
      mat.setParameter("uCameraPos", new Float32Array([0, 4, 10]));
      mat.setParameter("uSunDir", new Float32Array([-0.5, -0.35, -0.75]));
      mat.setParameter("uBaseColor", new Float32Array(cfg.bannerColorRgb));
      mat.setParameter("uSssColor", new Float32Array(cfg.bannerSssRgb));
      mat.setParameter("uFogColor", new Float32Array([0.2, 0.2, 0.22]));
      mat.setParameter("uFogDensity", app.scene.fog.density);
      mat.setParameter("uFurnaceGlow", 0);
      mat.update();
      this.materials.push(mat);

      const ent = new pc.Entity(`sss-banner-${i}`);
      ent.addComponent("render", {
        meshInstances: [new pc.MeshInstance(bannerMesh, mat)],
        castShadows: false,
        receiveShadows: false
      });
      // Hang just inward from upper catwalk rail (y = 11.4m down to 5.2m — well above vehicles)
      const yawDeg = Math.atan2(-w.nx, -w.nz) * (180 / Math.PI);
      ent.setPosition(w.centerX - w.nx * 0.9, w.height + 2.8, w.centerZ - w.nz * 0.9);
      ent.setEulerAngles(0, yawDeg, 0);
      this.root.addChild(ent);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.root.enabled = enabled;
  }

  update(
    dt: number,
    cameraPos: pc.Vec3,
    sunLightDir: pc.Vec3,
    fogColor: pc.Color,
    fogDensity: number,
    furnaceGlow: number
  ): void {
    if (!this.enabled) return;
    this.animTime += dt;
    this.tmpCamArr[0] = cameraPos.x;
    this.tmpCamArr[1] = cameraPos.y;
    this.tmpCamArr[2] = cameraPos.z;
    this.tmpSunArr[0] = sunLightDir.x;
    this.tmpSunArr[1] = sunLightDir.y;
    this.tmpSunArr[2] = sunLightDir.z;
    this.tmpFogArr[0] = fogColor.r;
    this.tmpFogArr[1] = fogColor.g;
    this.tmpFogArr[2] = fogColor.b;
    for (let i = 0; i < this.materials.length; i++) {
      const mat = this.materials[i]!;
      mat.setParameter("uTime", this.animTime);
      mat.setParameter("uCameraPos", this.tmpCamArr);
      mat.setParameter("uSunDir", this.tmpSunArr);
      mat.setParameter("uFogColor", this.tmpFogArr);
      mat.setParameter("uFogDensity", fogDensity);
      mat.setParameter("uFurnaceGlow", furnaceGlow);
    }
  }

  destroy(): void {
    for (const m of this.materials) m.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    this.root.destroy();
  }
}
