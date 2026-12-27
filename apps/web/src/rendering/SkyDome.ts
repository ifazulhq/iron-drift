import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";

interface SkyDomeProfile {
  readonly zenithRgb: readonly [number, number, number];
  readonly midSkyRgb: readonly [number, number, number];
  readonly horizonRgb: readonly [number, number, number];
  readonly groundRgb: readonly [number, number, number];
  readonly sunDir: readonly [number, number, number];
  readonly sunColorRgb: readonly [number, number, number];
  readonly sunIntensity: number;
  readonly sunGlowPower: number;
  readonly cloudColorLit: readonly [number, number, number];
  readonly cloudColorDark: readonly [number, number, number];
  readonly cloudCoverage: number;
  readonly cloudDensity: number;
  readonly cloudScale: number;
  readonly cloudSpeed: number;
  readonly hazePower: number;
}

const SKY_PROFILES: Readonly<Record<ArenaId, SkyDomeProfile>> = {
  foundry_pit: {
    // Late-afternoon industrial sunset with lush drifting sunlit cumulus clouds
    zenithRgb: [0.16, 0.25, 0.42],
    midSkyRgb: [0.38, 0.46, 0.58],
    horizonRgb: [0.84, 0.58, 0.38],
    groundRgb: [0.22, 0.16, 0.13],
    sunDir: [-0.58, 0.24, -0.78],
    sunColorRgb: [1.0, 0.78, 0.48],
    sunIntensity: 2.2,
    sunGlowPower: 28.0,
    cloudColorLit: [1.0, 0.84, 0.64],
    cloudColorDark: [0.32, 0.34, 0.42],
    cloudCoverage: 0.46,
    cloudDensity: 1.45,
    cloudScale: 1.9,
    cloudSpeed: 0.012,
    hazePower: 4.0
  },
  frostbite: {
    // Crisp high-altitude arctic daylight sky with sculpted white cumulus & cirrus wisps
    zenithRgb: [0.18, 0.42, 0.78],
    midSkyRgb: [0.46, 0.68, 0.9],
    horizonRgb: [0.82, 0.9, 0.96],
    groundRgb: [0.62, 0.72, 0.82],
    sunDir: [-0.62, 0.32, -0.72],
    sunColorRgb: [1.0, 0.96, 0.88],
    sunIntensity: 2.0,
    sunGlowPower: 36.0,
    cloudColorLit: [1.0, 1.0, 1.0],
    cloudColorDark: [0.58, 0.68, 0.8],
    cloudCoverage: 0.44,
    cloudDensity: 1.35,
    cloudScale: 2.15,
    cloudSpeed: 0.009,
    hazePower: 3.4
  },
  dust_devil: {
    // Deep desert cerulean zenith fading into dusty warm amber canyon haze
    zenithRgb: [0.14, 0.38, 0.74],
    midSkyRgb: [0.42, 0.64, 0.86],
    horizonRgb: [0.9, 0.72, 0.52],
    groundRgb: [0.54, 0.36, 0.24],
    sunDir: [-0.46, 0.28, -0.84],
    sunColorRgb: [1.0, 0.88, 0.64],
    sunIntensity: 2.35,
    sunGlowPower: 32.0,
    cloudColorLit: [1.0, 0.93, 0.82],
    cloudColorDark: [0.62, 0.54, 0.48],
    cloudCoverage: 0.38,
    cloudDensity: 1.15,
    cloudScale: 2.4,
    cloudSpeed: 0.011,
    hazePower: 4.5
  },
  neon_district: {
    // Moody metropolitan cyber-night sky with storm clouds lit underneath by city glow
    zenithRgb: [0.025, 0.042, 0.11],
    midSkyRgb: [0.055, 0.088, 0.2],
    horizonRgb: [0.14, 0.12, 0.28],
    groundRgb: [0.04, 0.05, 0.09],
    sunDir: [0.54, 0.38, -0.75],
    sunColorRgb: [0.72, 0.86, 1.0],
    sunIntensity: 0.95,
    sunGlowPower: 64.0,
    cloudColorLit: [0.24, 0.38, 0.62],
    cloudColorDark: [0.045, 0.06, 0.125],
    cloudCoverage: 0.54,
    cloudDensity: 1.35,
    cloudScale: 2.2,
    cloudSpeed: 0.014,
    hazePower: 3.6
  }
};

const SKY_VS = /* glsl */ `
attribute vec3 aPosition;
uniform mat4 matrix_viewProjection;
uniform vec3 uCameraPos;
varying vec3 vDir;

void main(void) {
  vDir = aPosition;
  vec3 wp = uCameraPos + aPosition * 340.0;
  vec4 clip = matrix_viewProjection * vec4(wp, 1.0);
  // Keep sky dome strictly at far clip plane without ever clipping behind farClip
  gl_Position = vec4(clip.xy, clip.w * 0.9999, clip.w);
}
`;

const SKY_FS = /* glsl */ `
precision highp float;

varying vec3 vDir;

uniform vec3 uZenith;
uniform vec3 uMidSky;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform float uSunGlowPower;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uCloudCoverage;
uniform float uCloudDensity;
uniform float uCloudScale;
uniform float uHazePower;
uniform float uTime;

float skHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float skNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(skHash(i), skHash(i + vec2(1.0, 0.0)), u.x),
    mix(skHash(i + vec2(0.0, 1.0)), skHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float skFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * skNoise(p);
    p = rot * p * 2.03 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

void main(void) {
  vec3 dir = normalize(vDir);
  float elev = clamp(dir.y, -1.0, 1.0);
  vec3 sunDir = normalize(uSunDir);

  // Smooth multi-band atmospheric scattering gradient
  float hMid = smoothstep(0.0, 0.34, max(0.0, elev));
  float hTop = smoothstep(0.22, 0.92, max(0.0, elev));
  vec3 sky = mix(uHorizon, uMidSky, hMid);
  sky = mix(sky, uZenith, hTop);

  // Subtle below-horizon blend so gaps between mountains never turn black
  if (elev < 0.0) {
    sky = mix(uHorizon, uGround, smoothstep(0.0, -0.25, elev));
  }

  // Forward solar / lunar Mie aureole + crisp bright disc
  float cosSun = max(0.0, dot(dir, sunDir));
  float mieGlow = pow(cosSun, 6.0) * 0.32 + pow(cosSun, uSunGlowPower) * 0.65;
  float sunDisc = smoothstep(0.9985, 0.9996, cosSun) * 3.8;
  sky += uSunColor * (mieGlow + sunDisc) * uSunIntensity * smoothstep(-0.06, 0.06, elev);

  // Layered drifting volumetric-feel cumulus + high cirrus clouds above horizon
  if (elev > 0.015) {
    vec2 planeUv = (dir.xz / (elev + 0.14)) * uCloudScale;
    vec2 drift1 = vec2(uTime * 1.0, uTime * 0.38);
    vec2 drift2 = vec2(uTime * 0.55, -uTime * 0.22);

    float baseN = skFbm(planeUv + drift1);
    float detailN = skFbm(planeUv * 2.4 + drift2 + vec2(4.2, -3.7));
    float shape = baseN * 0.72 + detailN * 0.28;

    float thresh = 1.0 - uCloudCoverage;
    float alpha = smoothstep(thresh - 0.12, thresh + 0.24, shape) * uCloudDensity;
    // Soft horizon fade so clouds tuck naturally behind distant mountains & haze
    alpha *= smoothstep(0.015, 0.18, elev);
    alpha = clamp(alpha, 0.0, 0.96);

    // Directional self-shadowing: sample shifted slightly toward sun for sunlit rims + shaded bellies
    vec2 sunStep = normalize(sunDir.xz + vec2(0.0001)) * 0.16;
    float sunSample = skFbm(planeUv + drift1 + sunStep);
    float rimLight = clamp((baseN - sunSample) * 3.4 + 0.52, 0.0, 1.0);
    float silverLining = pow(cosSun, 10.0) * (1.0 - alpha * 0.55) * 0.65;

    vec3 cloudCol = mix(uCloudDark, uCloudLit, rimLight) + uSunColor * silverLining * 0.55;

    // Wispy high-altitude cirrus veil for realistic depth
    float cirrus = skFbm(planeUv * vec2(0.55, 2.2) + drift2 * 1.6);
    float cirrusAlpha = smoothstep(0.54, 0.85, cirrus) * 0.26 * smoothstep(0.04, 0.26, elev);

    sky = mix(sky, mix(uCloudLit, uHorizon, 0.25), cirrusAlpha);
    sky = mix(sky, cloudCol, alpha);
  }

  // Horizon aerial haze band locking skyline silhouettes seamlessly into the sky
  float horizonHaze = pow(1.0 - max(0.0, elev), uHazePower);
  sky = mix(sky, uHorizon, horizonHaze * 0.42);

  gl_FragColor = vec4(sky, 1.0);
}
`;

/**
 * Self-contained camera-locked HDR procedural Sky Dome with drifting layered
 * volumetric-style clouds, Mie sun scattering, and horizon haze.
 * Guarantees crisp real-world skies in every arena (fixing black skyboxes).
 */
export class ProceduralSkyDome {
  private readonly entity: pc.Entity;
  private readonly mesh: pc.Mesh;
  private readonly material: pc.ShaderMaterial;
  private readonly profile: SkyDomeProfile;
  private readonly tmpCamArr = new Float32Array(3);
  private animTime = 0;

  constructor(app: pc.Application, parent: pc.Entity, arenaId: ArenaId) {
    this.profile = SKY_PROFILES[arenaId];
    const dev = app.graphicsDevice;

    this.mesh = pc.createSphere(dev, { radius: 1.0, latitudeBands: 24, longitudeBands: 36 });
    this.material = new pc.ShaderMaterial({
      uniqueName: `IronDriftSkyDome_${arenaId}`,
      attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexGLSL: SKY_VS,
      fragmentGLSL: SKY_FS
    });
    this.material.cull = pc.CULLFACE_FRONT;
    this.material.depthWrite = false;
    this.material.depthTest = true;

    const p = this.profile;
    this.material.setParameter("uCameraPos", this.tmpCamArr);
    this.material.setParameter("uZenith", new Float32Array(p.zenithRgb));
    this.material.setParameter("uMidSky", new Float32Array(p.midSkyRgb));
    this.material.setParameter("uHorizon", new Float32Array(p.horizonRgb));
    this.material.setParameter("uGround", new Float32Array(p.groundRgb));
    this.material.setParameter("uSunDir", new Float32Array(p.sunDir));
    this.material.setParameter("uSunColor", new Float32Array(p.sunColorRgb));
    this.material.setParameter("uSunIntensity", p.sunIntensity);
    this.material.setParameter("uSunGlowPower", p.sunGlowPower);
    this.material.setParameter("uCloudLit", new Float32Array(p.cloudColorLit));
    this.material.setParameter("uCloudDark", new Float32Array(p.cloudColorDark));
    this.material.setParameter("uCloudCoverage", p.cloudCoverage);
    this.material.setParameter("uCloudDensity", p.cloudDensity);
    this.material.setParameter("uCloudScale", p.cloudScale);
    this.material.setParameter("uHazePower", p.hazePower);
    this.material.setParameter("uTime", 0);
    this.material.update();

    const mi = new pc.MeshInstance(this.mesh, this.material);
    mi.cull = false;
    mi.castShadow = false;
    mi.receiveShadow = false;

    this.entity = new pc.Entity(`procedural-sky-dome-${arenaId}`);
    this.entity.addComponent("render", {
      meshInstances: [mi],
      castShadows: false,
      receiveShadows: false
    });
    // Render before everything else? Depth test puts it cleanly at clip far plane behind terrain.
    parent.addChild(this.entity);
  }

  get horizonHex(): string {
    const [r, g, b] = this.profile.horizonRgb;
    const toHex = (v: number): string =>
      Math.max(0, Math.min(255, Math.round(Math.pow(v, 1 / 2.2) * 255)))
        .toString(16)
        .padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  update(dt: number, cameraPos: pc.Vec3): void {
    this.animTime += dt * this.profile.cloudSpeed;
    this.tmpCamArr[0] = cameraPos.x;
    this.tmpCamArr[1] = cameraPos.y;
    this.tmpCamArr[2] = cameraPos.z;
    this.material.setParameter("uCameraPos", this.tmpCamArr);
    this.material.setParameter("uTime", this.animTime);
  }

  destroy(): void {
    this.entity.destroy();
    this.material.destroy();
    this.mesh.destroy();
  }
}
