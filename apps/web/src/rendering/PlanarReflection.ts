import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";

export type ReflectionSceneKind = ArenaId | "garage";

export interface PlanarReflectionConfig {
  readonly mode: "puddles" | "ice" | "sheen" | "showroom";
  readonly baseStrength: number;
  readonly puddleCoverage: number;
  readonly wetDarken: number;
  readonly distortion: number;
  readonly fresnelPower: number;
  readonly blurUv: number;
  readonly maxRadius: number;
  readonly planeSize: number;
  readonly planeY: number;
}

const REFLECTION_CONFIGS: Readonly<Record<ReflectionSceneKind, PlanarReflectionConfig>> = {
  neon_district: {
    mode: "puddles",
    baseStrength: 0.68,
    puddleCoverage: 0.56,
    wetDarken: 0.48,
    distortion: 0.0055,
    fresnelPower: 3.1,
    blurUv: 0.002,
    maxRadius: 92,
    planeSize: 152,
    planeY: 0.012
  },
  foundry_pit: {
    mode: "puddles",
    baseStrength: 0.52,
    puddleCoverage: 0.36,
    wetDarken: 0.22,
    distortion: 0.0055,
    fresnelPower: 3.5,
    blurUv: 0.0028,
    maxRadius: 86,
    planeSize: 152,
    planeY: 0.012
  },
  frostbite: {
    mode: "ice",
    baseStrength: 0.58,
    puddleCoverage: 0.46,
    wetDarken: 0.14,
    distortion: 0.004,
    fresnelPower: 3.0,
    blurUv: 0.0024,
    maxRadius: 88,
    planeSize: 152,
    planeY: 0.012
  },
  dust_devil: {
    mode: "sheen",
    baseStrength: 0.18,
    puddleCoverage: 0.24,
    wetDarken: 0.06,
    distortion: 0.008,
    fresnelPower: 4.4,
    blurUv: 0.0038,
    maxRadius: 72,
    planeSize: 152,
    planeY: 0.012
  },
  garage: {
    mode: "showroom",
    baseStrength: 0.56,
    puddleCoverage: 1.0,
    wetDarken: 0.28,
    distortion: 0.0028,
    fresnelPower: 3.0,
    blurUv: 0.0022,
    maxRadius: 22,
    planeSize: 34,
    planeY: 0.006
  }
} as const;

export function getPlanarReflectionConfig(kind: ReflectionSceneKind): PlanarReflectionConfig {
  return REFLECTION_CONFIGS[kind];
}

const PLANAR_REFLECT_LAYER_NAME = "PlanarReflect";

const VERTEX_GLSL = /* glsl */ `
attribute vec3 aPosition;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec3 vPositionW;

void main(void) {
  vec4 wp = matrix_model * vec4(aPosition, 1.0);
  vPositionW = wp.xyz;
  gl_Position = matrix_viewProjection * wp;
}
`;

const FRAGMENT_GLSL = /* glsl */ `
precision highp float;

varying vec3 vPositionW;

uniform sampler2D uReflectionTex;
uniform mat4 uReflectionVP;
uniform vec3 uCameraPos;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
uniform float uBaseStrength;
uniform float uPuddleCoverage;
uniform float uWetDarken;
uniform float uDistortion;
uniform float uFresnelPower;
uniform float uBlurUv;
uniform float uMaxRadius;
uniform float uMode; // 0 = puddles, 1 = ice, 2 = sheen, 3 = showroom
uniform float uCausticsStrength;

float prHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float prNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(prHash(i), prHash(i + vec2(1.0, 0.0)), u.x),
    mix(prHash(i + vec2(0.0, 1.0)), prHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float prFbm(vec2 p) {
  float v = 0.55 * prNoise(p);
  v += 0.30 * prNoise(p * 2.17 + vec2(9.2, -5.4));
  v += 0.15 * prNoise(p * 4.53 + vec2(-3.1, 12.7));
  return v;
}

void main(void) {
  float rDist = length(vPositionW.xz);
  float edgeFade = smoothstep(uMaxRadius, uMaxRadius * 0.42, rDist);
  if (edgeFade < 0.004) discard;

  float mask = 1.0;
  float sharpness = 1.0;
  if (uMode < 2.5) {
    // Organic puddles/oil/ice gathering naturally along low edges & drift lanes
    float nMacro = prFbm(vPositionW.xz * 0.048);
    float laneBias = smoothstep(14.0, 26.0, rDist) * 0.16;
    float edgePool = smoothstep(54.0, 68.0, rDist) * 0.14;
    float field = nMacro + laneBias + edgePool;
    float thresh = 1.0 - uPuddleCoverage;
    mask = smoothstep(thresh - 0.12, thresh + 0.14, field);
    sharpness = smoothstep(thresh, thresh + 0.24, field);
    if (mask < 0.01) discard;
  } else {
    // Showroom epoxy concrete: smooth reflective halo around turntable
    mask = smoothstep(15.5, 4.5, rDist) * (0.72 + 0.28 * prNoise(vPositionW.xz * 0.22));
    sharpness = 0.78;
  }

  vec4 clip = uReflectionVP * vec4(vPositionW, 1.0);
  if (clip.w <= 0.001) discard;
  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;

  // Subtle surface ripple / micro-normal distortion
  float nRipA = prNoise(vPositionW.xz * 0.9 + vec2(uTime * 0.35, -uTime * 0.22));
  float nRipB = prNoise(vPositionW.xz * 1.8 + vec2(-uTime * 0.28, uTime * 0.42));
  vec2 offset = vec2(nRipA - 0.5, nRipB - 0.5) * uDistortion * (uMode < 0.5 ? 1.0 : 0.65);
  vec2 sampleUv = clamp(uv + offset, vec2(0.002), vec2(0.998));

  // Sharp reflection inside puddles, softly blurred/stretched on damp ground
  float blur = uBlurUv * mix(2.2, 0.35, sharpness);
  vec3 c0 = texture2D(uReflectionTex, sampleUv).rgb;
  vec3 c1 = texture2D(uReflectionTex, clamp(sampleUv + vec2(blur, 0.0), vec2(0.002), vec2(0.998))).rgb;
  vec3 c2 = texture2D(uReflectionTex, clamp(sampleUv - vec2(blur, 0.0), vec2(0.002), vec2(0.998))).rgb;
  vec3 c3 = texture2D(uReflectionTex, clamp(sampleUv + vec2(0.0, blur * 1.6), vec2(0.002), vec2(0.998))).rgb;
  vec3 c4 = texture2D(uReflectionTex, clamp(sampleUv - vec2(0.0, blur * 1.6), vec2(0.002), vec2(0.998))).rgb;
  vec3 refl = (c0 * 0.36 + (c1 + c2 + c3 + c4) * 0.16);

  // Guard against overly bright white glare ("ice rink" blowout)
  refl = min(refl, vec3(3.2));

  vec3 viewVec = uCameraPos - vPositionW;
  float camDist = length(viewVec);
  vec3 V = viewVec / max(0.001, camDist);
  float ndv = clamp(V.y, 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, uFresnelPower);
  float refWeight = clamp((0.22 + 0.78 * fresnel) * uBaseStrength * mask * edgeFade, 0.0, 0.85);

  // Darken wet ground slightly so puddles read rain-slick, never washed white
  vec3 dampBase = vec3(0.015, 0.018, 0.024);
  vec3 col = mix(dampBase, refl * (1.0 - uWetDarken * 0.4), mix(0.6, 1.0, fresnel));

  // LEVEL 8 — Dual-layer drifting refractive caustic web strictly inside shallow puddles / black ice
  if (uCausticsStrength > 0.001 && (uMode < 1.5)) {
    vec2 cpA = vPositionW.xz * 0.42 + vec2(uTime * 0.24, -uTime * 0.17);
    vec2 cpB = vPositionW.xz * 0.67 + vec2(-uTime * 0.19, uTime * 0.28);
    float webA = abs(sin(cpA.x * 3.1 + prNoise(cpA) * 4.2) + cos(cpA.y * 2.9 + prNoise(cpA * 1.4) * 3.6));
    float webB = abs(sin(cpB.x * 2.8 - prNoise(cpB) * 3.8) + cos(cpB.y * 3.4 + prNoise(cpB * 1.2) * 3.4));
    float filament = pow(clamp(1.0 - min(webA, webB) * 0.55, 0.0, 1.0), 4.0);
    vec3 causticHue = uMode > 0.5 ? vec3(0.45, 0.88, 1.0) : vec3(0.28, 0.82, 1.0);
    col += causticHue * (filament * uCausticsStrength * mask * edgeFade * 0.85);
  }

  // Match exponential arena horizon fog
  float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.92));

  float outAlpha = clamp(refWeight + mask * uWetDarken * edgeFade * 0.42, 0.0, 0.88);
  gl_FragColor = vec4(col, outAlpha);
}
`;

function getOrCreateReflectLayer(scene: pc.Scene): pc.Layer {
  const existing = scene.layers.getLayerByName(PLANAR_REFLECT_LAYER_NAME);
  if (existing) return existing;
  const layer = new pc.Layer({ name: PLANAR_REFLECT_LAYER_NAME });
  const worldIdx = scene.layers.getOpaqueIndex(scene.layers.getLayerByName("World")!);
  if (worldIdx >= 0) {
    scene.layers.insertTransparent(layer, worldIdx + 1);
  } else {
    scene.layers.push(layer);
  }
  return layer;
}

/**
 * LEVEL 5 — Half-Resolution Mirrored Planar Reflections.
 * Mirrors the active camera across `y = config.planeY` into a half-res offscreen
 * RenderTarget (`priority = -1`, excluded from the overlay's own `PlanarReflect`
 * layer for zero feedback loop). Upward-facing ground planes are automatically
 * back-face culled when viewed from below.
 */
export class PlanarReflectionSystem {
  private readonly app: pc.Application;
  private readonly config: PlanarReflectionConfig;
  private readonly reflectLayer: pc.Layer;
  private readonly mainCamera: pc.CameraComponent;
  private readonly reflCameraEntity: pc.Entity;
  private readonly reflCamera: pc.CameraComponent;
  private readonly overlayEntity: pc.Entity;
  private readonly overlayMaterial: pc.ShaderMaterial;
  private renderTarget: pc.RenderTarget;
  private colorBuffer: pc.Texture;
  private lastW = 0;
  private lastH = 0;
  private enabled = false;
  private animTime = 0;

  private readonly tmpPos = new pc.Vec3();
  private readonly tmpFwd = new pc.Vec3();
  private readonly tmpTarget = new pc.Vec3();
  private readonly tmpVp = new pc.Mat4();
  private readonly tmpCamArr = new Float32Array(3);
  private readonly tmpFogArr = new Float32Array(3);

  constructor(
    app: pc.Application,
    mainCamera: pc.CameraComponent,
    kind: ReflectionSceneKind,
    initialEnabled = false
  ) {
    this.app = app;
    this.mainCamera = mainCamera;
    this.config = getPlanarReflectionConfig(kind);
    this.reflectLayer = getOrCreateReflectLayer(app.scene);

    // Ensure main camera renders the PlanarReflect layer
    const mainLayers = mainCamera.layers.slice();
    if (!mainLayers.includes(this.reflectLayer.id)) {
      mainLayers.push(this.reflectLayer.id);
      mainCamera.layers = mainLayers;
    }

    const { rt, tex } = this.createHalfResTarget();
    this.renderTarget = rt;
    this.colorBuffer = tex;

    // Mirrored reflection camera renders BEFORE main camera (priority = -1)
    // and strictly EXCLUDES the PlanarReflect layer (zero feedback loop).
    const reflLayers = mainCamera.layers.filter((id) => id !== this.reflectLayer.id);
    this.reflCameraEntity = new pc.Entity(`planar-refl-cam-${kind}`);
    this.reflCameraEntity.addComponent("camera", {
      clearColor: mainCamera.clearColor.clone(),
      fov: mainCamera.fov,
      nearClip: mainCamera.nearClip,
      farClip: mainCamera.farClip,
      priority: -1,
      layers: reflLayers,
      toneMapping: pc.TONEMAP_LINEAR,
      renderTarget: this.renderTarget
    });
    this.reflCamera = this.reflCameraEntity.camera!;
    app.root.addChild(this.reflCameraEntity);

    const modeNum =
      this.config.mode === "ice"
        ? 1.0
        : this.config.mode === "sheen"
          ? 2.0
          : this.config.mode === "showroom"
            ? 3.0
            : 0.0;

    this.overlayMaterial = new pc.ShaderMaterial({
      uniqueName: `IronDriftPlanarReflect_${kind}`,
      attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexGLSL: VERTEX_GLSL,
      fragmentGLSL: FRAGMENT_GLSL
    });
    this.overlayMaterial.blendType = pc.BLEND_NORMAL;
    this.overlayMaterial.depthWrite = false;
    this.overlayMaterial.cull = pc.CULLFACE_BACK;
    this.overlayMaterial.setParameter("uReflectionTex", this.colorBuffer);
    this.overlayMaterial.setParameter("uReflectionVP", new Float32Array(16));
    this.overlayMaterial.setParameter("uCameraPos", new Float32Array([0, 4, 10]));
    this.overlayMaterial.setParameter("uFogColor", new Float32Array([0.1, 0.1, 0.12]));
    this.overlayMaterial.setParameter("uFogDensity", app.scene.fog.density);
    this.overlayMaterial.setParameter("uTime", 0);
    this.overlayMaterial.setParameter("uBaseStrength", this.config.baseStrength);
    this.overlayMaterial.setParameter("uPuddleCoverage", this.config.puddleCoverage);
    this.overlayMaterial.setParameter("uWetDarken", this.config.wetDarken);
    this.overlayMaterial.setParameter("uDistortion", this.config.distortion);
    this.overlayMaterial.setParameter("uFresnelPower", this.config.fresnelPower);
    this.overlayMaterial.setParameter("uBlurUv", this.config.blurUv);
    this.overlayMaterial.setParameter("uMaxRadius", this.config.maxRadius);
    this.overlayMaterial.setParameter("uMode", modeNum);
    this.overlayMaterial.setParameter("uCausticsStrength", 0.0);
    this.overlayMaterial.update();

    this.overlayEntity = new pc.Entity(`planar-refl-overlay-${kind}`);
    this.overlayEntity.addComponent("render", {
      type: "plane",
      material: this.overlayMaterial,
      castShadows: false,
      receiveShadows: false,
      layers: [this.reflectLayer.id]
    });
    this.overlayEntity.setPosition(0, this.config.planeY, 0);
    this.overlayEntity.setLocalScale(this.config.planeSize, 1, this.config.planeSize);
    app.root.addChild(this.overlayEntity);

    this.setEnabled(initialEnabled);
  }

  private createHalfResTarget(): { rt: pc.RenderTarget; tex: pc.Texture } {
    const dev = this.app.graphicsDevice;
    const w = Math.max(256, Math.floor(dev.width * 0.5));
    const h = Math.max(144, Math.floor(dev.height * 0.5));
    this.lastW = w;
    this.lastH = h;
    const format = dev.textureHalfFloatRenderable
      ? pc.PIXELFORMAT_RGBA16F
      : pc.PIXELFORMAT_RGBA8;
    const tex = new pc.Texture(dev, {
      name: "PlanarReflectionRT",
      width: w,
      height: h,
      format,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE
    });
    const rt = new pc.RenderTarget({
      colorBuffer: tex,
      depth: true
    });
    return { rt, tex };
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.reflCameraEntity.enabled = enabled;
    this.overlayEntity.enabled = enabled;
  }

  setCausticsEnabled(enabled: boolean, strength = 0.58): void {
    this.overlayMaterial.setParameter("uCausticsStrength", enabled ? strength : 0.0);
  }

  update(dt: number): void {
    if (!this.enabled) return;
    this.animTime += dt;

    // Resize half-res RT cleanly if viewport changes
    const dev = this.app.graphicsDevice;
    const targetW = Math.max(256, Math.floor(dev.width * 0.5));
    const targetH = Math.max(144, Math.floor(dev.height * 0.5));
    if (Math.abs(targetW - this.lastW) > 16 || Math.abs(targetH - this.lastH) > 16) {
      this.reflCamera.renderTarget = null;
      this.renderTarget.destroy();
      this.colorBuffer.destroy();
      const next = this.createHalfResTarget();
      this.renderTarget = next.rt;
      this.colorBuffer = next.tex;
      this.reflCamera.renderTarget = this.renderTarget;
      this.overlayMaterial.setParameter("uReflectionTex", this.colorBuffer);
    }

    const mainEnt = this.mainCamera.entity;
    this.tmpPos.copy(mainEnt.getPosition());
    this.tmpFwd.copy(mainEnt.forward);

    // Mirror camera position & look target across horizontal plane y = planeY
    const py = this.config.planeY;
    const reflPosY = 2 * py - this.tmpPos.y;
    this.tmpTarget.set(
      this.tmpPos.x + this.tmpFwd.x * 16,
      2 * py - (this.tmpPos.y + this.tmpFwd.y * 16),
      this.tmpPos.z + this.tmpFwd.z * 16
    );

    this.reflCameraEntity.setPosition(this.tmpPos.x, reflPosY, this.tmpPos.z);
    this.reflCameraEntity.lookAt(this.tmpTarget, pc.Vec3.UP);
    this.reflCamera.fov = this.mainCamera.fov;
    this.reflCamera.nearClip = this.mainCamera.nearClip;
    this.reflCamera.farClip = this.mainCamera.farClip;
    this.reflCamera.clearColor.copy(this.mainCamera.clearColor);

    this.tmpVp.mul2(this.reflCamera.projectionMatrix, this.reflCamera.viewMatrix);
    this.overlayMaterial.setParameter("uReflectionVP", this.tmpVp.data);
    this.tmpCamArr[0] = this.tmpPos.x;
    this.tmpCamArr[1] = this.tmpPos.y;
    this.tmpCamArr[2] = this.tmpPos.z;
    this.overlayMaterial.setParameter("uCameraPos", this.tmpCamArr);
    const fc = this.app.scene.fog.color;
    this.tmpFogArr[0] = fc.r;
    this.tmpFogArr[1] = fc.g;
    this.tmpFogArr[2] = fc.b;
    this.overlayMaterial.setParameter("uFogColor", this.tmpFogArr);
    this.overlayMaterial.setParameter("uFogDensity", this.app.scene.fog.density);
    this.overlayMaterial.setParameter("uTime", this.animTime);
  }

  destroy(): void {
    this.reflCamera.renderTarget = null;
    this.overlayEntity.destroy();
    this.reflCameraEntity.destroy();
    this.overlayMaterial.destroy();
    this.renderTarget.destroy();
    this.colorBuffer.destroy();
  }
}
