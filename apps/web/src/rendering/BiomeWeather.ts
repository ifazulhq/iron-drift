import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";
import { createSeededRng, hashVisualSeed } from "./VisualFeatures";

export interface BiomeWeatherConfig {
  readonly kind: "embers" | "rain" | "sand" | "snow";
  readonly particleCount: number;
  readonly colorRgb: readonly [number, number, number];
  readonly sprayHex: string;
  readonly sizeX: number;
  readonly sizeY: number;
  readonly velocity: readonly [number, number, number];
  readonly swayAmp: number;
  readonly opacity: number;
  readonly additive: boolean;
}

const WEATHER_CONFIGS: Readonly<Record<ArenaId, BiomeWeatherConfig>> = {
  foundry_pit: {
    kind: "embers",
    particleCount: 520,
    colorRgb: [1.0, 0.56, 0.18],
    sprayHex: "#7A7672",
    sizeX: 0.032,
    sizeY: 0.065,
    velocity: [0.9, 1.9, 0.5],
    swayAmp: 0.8,
    opacity: 0.56,
    additive: true
  },
  neon_district: {
    kind: "rain",
    particleCount: 1650,
    colorRgb: [0.68, 0.84, 1.0],
    sprayHex: "#8EA4BD",
    sizeX: 0.025,
    sizeY: 0.72,
    velocity: [-2.4, -19.5, -1.6],
    swayAmp: 0.08,
    opacity: 0.34,
    additive: true
  },
  dust_devil: {
    kind: "sand",
    particleCount: 1200,
    colorRgb: [0.9, 0.68, 0.44],
    sprayHex: "#B5784C",
    sizeX: 0.14,
    sizeY: 0.09,
    velocity: [9.5, -0.8, 3.2],
    swayAmp: 1.2,
    opacity: 0.32,
    additive: false
  },
  frostbite: {
    kind: "snow",
    particleCount: 1350,
    colorRgb: [0.92, 0.96, 1.0],
    sprayHex: "#DCEAF5",
    sizeX: 0.09,
    sizeY: 0.09,
    velocity: [2.8, -3.4, 1.4],
    swayAmp: 1.15,
    opacity: 0.62,
    additive: false
  }
} as const;

export function getBiomeWeatherConfig(arenaId: ArenaId): BiomeWeatherConfig {
  return WEATHER_CONFIGS[arenaId];
}

const WEATHER_VS = /* glsl */ `
attribute vec3 aPosition;
attribute vec2 aUv0;
attribute vec4 aTexCoord1; // (seedX, seedY, seedZ, phase)

uniform mat4 matrix_view;
uniform mat4 matrix_viewProjection;
uniform vec3 uCameraPos;
uniform vec3 uVelocity;
uniform vec3 uCarVel;
uniform vec2 uSize;
uniform float uTime;
uniform float uSwayAmp;
uniform float uSurgeMult;
uniform float uIsRain;

varying vec2 vUv;
varying float vAlpha;

void main(void) {
  vUv = aUv0;
  vec3 box = vec3(48.0, 22.0, 48.0);
  vec3 base = aTexCoord1.xyz * box;
  float phase = aTexCoord1.w;

  // Continuous GPU wrap-around around camera (zero CPU particle updates!)
  vec3 vel = uVelocity * uSurgeMult;
  vec3 drift = vel * uTime;
  vec3 rel = mod(base + drift - uCameraPos + box * 0.5, box) - box * 0.5;
  rel.x += sin(uTime * 1.4 + phase * 6.2831) * uSwayAmp;
  rel.z += cos(uTime * 1.1 + phase * 6.2831) * uSwayAmp * 0.8;

  vec3 centerW = uCameraPos + rel;
  vec3 rightW = vec3(matrix_view[0][0], matrix_view[1][0], matrix_view[2][0]);
  vec3 upW = vec3(matrix_view[0][1], matrix_view[1][1], matrix_view[2][1]);

  vec3 offset;
  if (uIsRain > 0.5) {
    // Lean rain streaks dynamically with both wind and car velocity
    vec3 rawStreak = vel - uCarVel * 0.35;
    vec3 streakDir = length(rawStreak) > 1e-4 ? normalize(rawStreak) : vec3(0.0, -1.0, 0.0);
    vec3 toCam = uCameraPos - centerW;
    vec3 viewDir = length(toCam) > 1e-4 ? normalize(toCam) : vec3(0.0, 0.0, 1.0);
    vec3 crossVec = cross(streakDir, viewDir);
    vec3 sideDir = length(crossVec) > 1e-4 ? normalize(crossVec) : rightW;
    offset = sideDir * (aPosition.x * uSize.x) - streakDir * (aPosition.y * uSize.y * (1.0 + length(uCarVel) * 0.015));
  } else {
    offset = rightW * (aPosition.x * uSize.x) + upW * (aPosition.y * uSize.y);
  }

  float dist = length(rel);
  float nearFade = smoothstep(3.8, 8.2, dist);
  float farFade = smoothstep(24.0, 12.0, dist);
  float groundFade = smoothstep(-0.2, 0.8, centerW.y);
  vAlpha = nearFade * farFade * groundFade * (0.72 + 0.28 * sin(uTime * 4.5 + phase * 18.0));

  gl_Position = matrix_viewProjection * vec4(centerW + offset, 1.0);
}
`;

const WEATHER_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying float vAlpha;

uniform vec3 uColor;
uniform float uOpacity;
uniform float uIsRain;

void main(void) {
  vec2 centered = vUv - vec2(0.5);
  float shape;
  if (uIsRain > 0.5) {
    float hx = 1.0 - smoothstep(0.05, 0.45, abs(centered.x));
    float hy = 1.0 - smoothstep(0.1, 0.5, abs(centered.y));
    shape = hx * hy;
  } else {
    float d = length(centered) * 2.0;
    shape = clamp(1.0 - d * d, 0.0, 1.0);
  }
  float a = shape * vAlpha * uOpacity;
  if (a < 0.008) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

/**
 * LEVEL 9 — Single-draw-call GPU vertex-animated biome weather volume
 * wrapped seamlessly around the camera (embers, rain, sand, or snow).
 */
export class BiomeWeatherVolume {
  private readonly entity: pc.Entity;
  private readonly mesh: pc.Mesh;
  private readonly material: pc.ShaderMaterial;
  private readonly config: BiomeWeatherConfig;
  private readonly tmpCamArr = new Float32Array(3);
  private readonly tmpVelArr = new Float32Array(3);
  private readonly tmpCarVelArr = new Float32Array(3);
  private animTime = 0;
  private enabled = true;

  constructor(
    app: pc.Application,
    parent: pc.Entity,
    arenaId: ArenaId,
    particleMultiplier = 1.0,
    initialEnabled = true
  ) {
    this.config = getBiomeWeatherConfig(arenaId);
    const count = Math.max(120, Math.round(this.config.particleCount * Math.max(0.25, particleMultiplier)));
    const rng = createSeededRng(hashVisualSeed(`weather-${arenaId}`));

    const pos = new Float32Array(count * 4 * 3);
    const uv = new Float32Array(count * 4 * 2);
    const seed = new Float32Array(count * 4 * 4);
    const idx = new Uint32Array(count * 6);

    const corners: ReadonlyArray<[number, number, number, number]> = [
      [-1, -1, 0, 0],
      [1, -1, 1, 0],
      [1, 1, 1, 1],
      [-1, 1, 0, 1]
    ];

    for (let i = 0; i < count; i++) {
      const sx = rng();
      const sy = rng();
      const sz = rng();
      const ph = rng();
      const baseV = i * 4;
      for (let c = 0; c < 4; c++) {
        const [qx, qy, u, v] = corners[c]!;
        const pIdx = (baseV + c) * 3;
        pos[pIdx] = qx;
        pos[pIdx + 1] = qy;
        pos[pIdx + 2] = 0;
        const uIdx = (baseV + c) * 2;
        uv[uIdx] = u;
        uv[uIdx + 1] = v;
        const sIdx = (baseV + c) * 4;
        seed[sIdx] = sx;
        seed[sIdx + 1] = sy;
        seed[sIdx + 2] = sz;
        seed[sIdx + 3] = ph;
      }
      const ii = i * 6;
      idx[ii] = baseV;
      idx[ii + 1] = baseV + 1;
      idx[ii + 2] = baseV + 2;
      idx[ii + 3] = baseV;
      idx[ii + 4] = baseV + 2;
      idx[ii + 5] = baseV + 3;
    }

    const dev = app.graphicsDevice;
    this.mesh = new pc.Mesh(dev);
    this.mesh.setPositions(pos);
    this.mesh.setUvs(0, uv);
    this.mesh.setVertexStream(pc.SEMANTIC_TEXCOORD1, seed, 4);
    this.mesh.setIndices(idx);
    this.mesh.update();

    this.material = new pc.ShaderMaterial({
      uniqueName: `IronDriftBiomeWeather_${arenaId}`,
      attributes: {
        aPosition: pc.SEMANTIC_POSITION,
        aUv0: pc.SEMANTIC_TEXCOORD0,
        aTexCoord1: pc.SEMANTIC_TEXCOORD1
      },
      vertexGLSL: WEATHER_VS,
      fragmentGLSL: WEATHER_FS
    });
    this.material.blendType = this.config.additive ? pc.BLEND_ADDITIVEALPHA : pc.BLEND_NORMAL;
    this.material.depthWrite = false;
    this.material.cull = pc.CULLFACE_NONE;
    this.tmpVelArr[0] = this.config.velocity[0];
    this.tmpVelArr[1] = this.config.velocity[1];
    this.tmpVelArr[2] = this.config.velocity[2];
    this.material.setParameter("uCameraPos", this.tmpCamArr);
    this.material.setParameter("uVelocity", this.tmpVelArr);
    this.material.setParameter("uCarVel", this.tmpCarVelArr);
    this.material.setParameter("uSize", new Float32Array([this.config.sizeX, this.config.sizeY]));
    this.material.setParameter("uColor", new Float32Array(this.config.colorRgb));
    this.material.setParameter("uTime", 0);
    this.material.setParameter("uSwayAmp", this.config.swayAmp);
    this.material.setParameter("uOpacity", this.config.opacity);
    this.material.setParameter("uSurgeMult", 1.0);
    this.material.setParameter("uIsRain", this.config.kind === "rain" ? 1.0 : 0.0);
    this.material.update();

    const mi = new pc.MeshInstance(this.mesh, this.material);
    mi.cull = false;
    mi.castShadow = false;
    mi.receiveShadow = false;

    this.entity = new pc.Entity(`biome-weather-${arenaId}`);
    this.entity.addComponent("render", {
      meshInstances: [mi],
      castShadows: false,
      receiveShadows: false
    });
    this.entity.enabled = initialEnabled;
    this.enabled = initialEnabled;
    parent.addChild(this.entity);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.entity.enabled = enabled;
  }

  update(
    dt: number,
    cameraPos: pc.Vec3,
    carVx: number,
    carVz: number,
    surgeActive = false
  ): void {
    if (!this.enabled) return;
    this.animTime += dt;
    this.tmpCamArr[0] = cameraPos.x;
    this.tmpCamArr[1] = cameraPos.y;
    this.tmpCamArr[2] = cameraPos.z;
    this.tmpCarVelArr[0] = carVx;
    this.tmpCarVelArr[1] = 0;
    this.tmpCarVelArr[2] = carVz;
    this.material.setParameter("uTime", this.animTime);
    this.material.setParameter("uCameraPos", this.tmpCamArr);
    this.material.setParameter("uCarVel", this.tmpCarVelArr);
    this.material.setParameter("uSurgeMult", surgeActive ? 1.85 : 1.0);
    this.material.setParameter(
      "uOpacity",
      this.config.opacity * (surgeActive ? 1.45 : 1.0)
    );
  }

  destroy(): void {
    this.entity.destroy();
    this.material.destroy();
    this.mesh.destroy();
  }
}

interface SprayPuff {
  entity: pc.Entity;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

function makeSprayTex(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(255,255,255,0.75)");
    g.addColorStop(0.5, "rgba(255,255,255,0.32)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new pc.Texture(device, {
    width: 64,
    height: 64,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * LEVEL 9 — Zero-allocation pooled rear tire spray & drift smoke plumes
 * matched to each arena biome (smoke, rain mist, red desert dust, snow tails).
 */
export class TireSprayPool {
  private readonly puffs: SprayPuff[] = [];
  private readonly material: pc.StandardMaterial;
  private readonly texture: pc.Texture;
  private cursor = 0;
  private emitAccum = 0;
  private enabled = true;

  constructor(app: pc.Application, parent: pc.Entity, arenaId: ArenaId, capacity = 36) {
    const cfg = getBiomeWeatherConfig(arenaId);
    this.texture = makeSprayTex(app.graphicsDevice);
    this.material = new pc.StandardMaterial();
    const sprayCol = new pc.Color().fromString(cfg.sprayHex);
    this.material.diffuse = sprayCol;
    this.material.emissive = sprayCol;
    this.material.emissiveIntensity = 0.85;
    this.material.opacityMap = this.texture;
    this.material.opacityMapChannel = "a";
    this.material.opacity = 0.42;
    this.material.blendType = pc.BLEND_NORMAL;
    this.material.depthWrite = false;
    this.material.cull = pc.CULLFACE_NONE;
    this.material.useLighting = false;
    this.material.update();

    for (let i = 0; i < capacity; i++) {
      const e = new pc.Entity(`tire-spray-${i}`);
      e.addComponent("render", {
        type: "plane",
        material: this.material,
        castShadows: false,
        receiveShadows: false
      });
      e.enabled = false;
      parent.addChild(e);
      this.puffs.push({ entity: e, vx: 0, vy: 0, vz: 0, age: 0, life: 0.65, active: false });
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (const p of this.puffs) {
        p.active = false;
        p.entity.enabled = false;
      }
    }
  }

  emitPair(
    x: number,
    y: number,
    z: number,
    yaw: number,
    trackWidth: number,
    rearOffset: number,
    speed: number,
    dt: number
  ): void {
    if (!this.enabled || speed < 6) return;
    this.emitAccum += dt;
    if (this.emitAccum < 0.045) return;
    this.emitAccum = 0;

    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const rx = cosY;
    const rz = -sinY;
    const bx = sinY;
    const bz = cosY;

    for (const side of [-1, 1]) {
      const slot = this.puffs[this.cursor];
      this.cursor = (this.cursor + 1) % this.puffs.length;
      if (!slot) continue;
      slot.active = true;
      slot.age = 0;
      slot.life = 0.55 + Math.random() * 0.25;
      slot.entity.enabled = true;
      slot.entity.setPosition(
        x + bx * rearOffset + rx * side * (trackWidth * 0.48),
        y + 0.35,
        z + bz * rearOffset + rz * side * (trackWidth * 0.48)
      );
      slot.vx = bx * (1.8 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2;
      slot.vy = 1.6 + Math.random() * 1.1;
      slot.vz = bz * (1.8 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2;
    }
  }

  update(dt: number, cameraPos: pc.Vec3): void {
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p || !p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.entity.enabled = false;
        continue;
      }
      const t = p.age / p.life;
      const cur = p.entity.getPosition();
      p.entity.setPosition(cur.x + p.vx * dt, cur.y + p.vy * dt, cur.z + p.vz * dt);
      p.entity.lookAt(cameraPos);
      p.entity.rotateLocal(90, 0, 0);
      const grow = Math.min(1.0, t / 0.25);
      const shrink = t > 0.55 ? 1.0 - (t - 0.55) / 0.45 : 1.0;
      const sc = (0.65 + t * 1.95) * grow * Math.max(0.01, shrink);
      p.entity.setLocalScale(sc, 1, sc);
    }
  }

  destroy(): void {
    for (const p of this.puffs) p.entity.destroy();
    this.material.destroy();
    this.texture.destroy();
  }
}
