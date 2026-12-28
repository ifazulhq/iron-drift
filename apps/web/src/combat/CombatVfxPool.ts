import * as pc from "playcanvas";
import {
  COLOR_PALETTE,
  type ExplosionEvent,
  type MineState,
  type PickupState,
  type ProjectileState
} from "@iron-drift/shared";
import type { DynamicLightRequest } from "../rendering/ProximityLightPool";

interface BlastDebris {
  entity: pc.Entity;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

interface BlastScorchDecal {
  entity: pc.Entity;
  mat: pc.StandardMaterial;
  age: number;
  life: number;
  active: boolean;
}

interface ActiveExplosion {
  group: pc.Entity;
  flashCore: pc.Entity;
  core: pc.Entity;
  ring: pc.Entity;
  dustRing: pc.Entity;
  dome: pc.Entity;
  smokeA: pc.Entity;
  smokeB: pc.Entity;
  smokeC: pc.Entity;
  light: pc.LightComponent;
  debris: BlastDebris[];
  flashMat: pc.StandardMaterial;
  coreMat: pc.StandardMaterial;
  ringMat: pc.StandardMaterial;
  dustRingMat: pc.StandardMaterial;
  domeMat: pc.StandardMaterial;
  smokeMat: pc.StandardMaterial;
  debrisMat: pc.StandardMaterial;
  isElectric: boolean;
  age: number;
  duration: number;
  maxScale: number;
  baseLightIntensity: number;
  active: boolean;
}

interface PickupSpark {
  entity: pc.Entity;
  vx: number;
  vy: number;
  vz: number;
}

interface ActivePickupClaim {
  group: pc.Entity;
  ring: pc.Entity;
  pillar: pc.Entity;
  light: pc.LightComponent;
  sparks: PickupSpark[];
  ringMat: pc.StandardMaterial;
  pillarMat: pc.StandardMaterial;
  sparkMat: pc.StandardMaterial;
  age: number;
  duration: number;
  active: boolean;
}

interface PickupCrateRig {
  root: pc.Entity;
  crateBody: pc.Entity;
  bodyEntity: pc.Entity;
  stripFront: pc.Entity;
  stripBack: pc.Entity;
  beaconBeam: pc.Entity;
  beamMat: pc.StandardMaterial;
  payloads: Record<PickupPayloadKind, pc.Entity>;
}

type PickupPayloadKind = "rocket" | "mine" | "coil" | "repair" | "shield" | "orbital" | "gravity";

interface WeaponVisualSpec {
  readonly code: string;
  readonly label: string;
  readonly accentHex: string;
  readonly payload: PickupPayloadKind;
}

const WEAPON_VISUAL_SPECS: Readonly<Record<string, WeaponVisualSpec>> = {
  homing_rocket: { code: "RKT", label: "HOMING ROCKET", accentHex: "#E87532", payload: "rocket" },
  proximity_mine: { code: "MINE", label: "PROXIMITY MINE", accentHex: "#E44949", payload: "mine" },
  emp: { code: "EMP", label: "EMP SHOCKWAVE", accentHex: COLOR_PALETTE.secondary, payload: "coil" },
  nano_repair: { code: "REP", label: "NANO REPAIR", accentHex: COLOR_PALETTE.success, payload: "repair" },
  tesla_arc: { code: "ARC", label: "TESLA ARC", accentHex: "#8B5CF6", payload: "coil" },
  aegis_shield: { code: "SHD", label: "AEGIS SHIELD", accentHex: "#39B9D8", payload: "shield" },
  orbital_strike: { code: "ORB", label: "ORBITAL STRIKE", accentHex: "#F4B942", payload: "orbital" },
  gravity_pulse: { code: "GRV", label: "GRAVITY PULSE", accentHex: "#C93BFF", payload: "gravity" }
};

function getWeaponSpec(weaponId: string | null | undefined): WeaponVisualSpec {
  return (
    (weaponId ? WEAPON_VISUAL_SPECS[weaponId] : undefined) ??
    WEAPON_VISUAL_SPECS.homing_rocket!
  );
}

/** Shared lookup so vehicle power-up auras always match ordnance crate colors 1:1. */
export function getWeaponVisualAccentHex(weaponId: string | null | undefined): string {
  return getWeaponSpec(weaponId).accentHex;
}

function makeGlowMat(
  colorHex: string,
  emissiveHex: string,
  intensity: number,
  additive = false
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(colorHex);
  mat.emissive = new pc.Color().fromString(emissiveHex);
  mat.emissiveIntensity = intensity;
  mat.metalness = 0.15;
  mat.gloss = 0.72;
  mat.useMetalness = true;
  if (additive) {
    mat.blendType = pc.BLEND_ADDITIVEALPHA;
    mat.depthWrite = false;
  }
  mat.update();
  return mat;
}

function makeMetalMat(colorHex: string, metalness: number, gloss: number): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(colorHex);
  mat.metalness = metalness;
  mat.gloss = gloss;
  mat.useMetalness = true;
  mat.update();
  return mat;
}

function makeRadialSoftTex(
  device: pc.GraphicsDevice,
  innerRgba: string,
  midRgba: string
): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.38, midRgba);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new pc.Texture(device, {
    width: 128,
    height: 128,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/** High-detail turbulent multi-lobe pyro explosion fireball texture. */
function makeTurbulentBlastTex(device: pc.GraphicsDevice): pc.Texture {
  const s = 128;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, s, s);
    // Base turbulent fiery core
    const lobes: ReadonlyArray<[number, number, number, string, string]> = [
      [64, 64, 52, "rgba(255,252,225,1)", "rgba(255,112,18,0.68)"],
      [42, 46, 32, "rgba(255,220,120,0.92)", "rgba(225,60,8,0.45)"],
      [88, 52, 30, "rgba(255,210,108,0.88)", "rgba(215,52,8,0.42)"],
      [54, 86, 34, "rgba(255,195,90,0.84)", "rgba(180,38,6,0.38)"],
      [82, 82, 28, "rgba(255,225,130,0.8)", "rgba(165,30,6,0.36)"]
    ];
    for (const [cx, cy, r, c0, c1] of lobes) {
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(0, c0);
      g.addColorStop(0.5, c1);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }
  }
  const tex = new pc.Texture(device, { width: s, height: s, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/** Realistic radial soot & cracked-asphalt blast scorch crater decal burned onto the ground. */
function makeBlastScorchTex(device: pc.GraphicsDevice): pc.Texture {
  const s = 256;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, s, s);
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 120);
    g.addColorStop(0.0, "rgba(6,5,5,0.92)");
    g.addColorStop(0.32, "rgba(16,12,10,0.74)");
    g.addColorStop(0.62, "rgba(28,22,18,0.38)");
    g.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // Jagged radial soot streaks & fracture rays
    ctx.strokeStyle = "rgba(8,6,5,0.78)";
    ctx.lineCap = "round";
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + ((i * 37) % 10) * 0.02;
      const len = 54 + ((i * 53) % 58);
      ctx.lineWidth = 2 + (i % 3) * 1.6;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(ang) * 14, 128 + Math.sin(ang) * 14);
      ctx.lineTo(128 + Math.cos(ang) * len, 128 + Math.sin(ang) * len);
      ctx.stroke();
    }

    // Subtle ember-warm inner ash halo
    const ash = ctx.createRadialGradient(128, 128, 4, 128, 128, 46);
    ash.addColorStop(0.0, "rgba(95,38,14,0.35)");
    ash.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = ash;
    ctx.fillRect(0, 0, s, s);
  }
  const tex = new pc.Texture(device, { width: s, height: s, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/** Crackling electric shockwave dome texture for EMP / Tesla / Gravity blasts. */
function makeElectricDomeTex(device: pc.GraphicsDevice): pc.Texture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    // Horizontal energy scan rings
    for (let y = 10; y < h; y += 16) {
      ctx.fillStyle = "rgba(210,248,255,0.28)";
      ctx.fillRect(0, y, w, 3);
    }
    // Jagged electric arcs
    ctx.strokeStyle = "rgba(255,255,255,0.88)";
    ctx.lineWidth = 2.4;
    for (let a = 0; a < 9; a++) {
      let x = (a / 9) * w;
      let y = 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (y < h - 8) {
        x += (((a * 31 + y * 13) % 19) - 9) * 1.4;
        y += 14;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const tex = new pc.Texture(device, { width: w, height: h, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_REPEAT;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Generates a vertical translucent gradient texture for supply-drop hologram beams
 * and pickup energy-transfer pillars (solid near dock pad, softly tapering upward).
 */
function makeBeamGradientTex(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, "rgba(255,255,255,0.65)");
    grad.addColorStop(0.32, "rgba(255,255,255,0.28)");
    grad.addColorStop(0.75, "rgba(255,255,255,0.08)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    // Subtle horizontal scanline bands
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    for (let y = 16; y < 248; y += 22) {
      ctx.fillRect(0, y, 64, 3);
    }
  }
  const tex = new pc.Texture(device, {
    width: 64,
    height: 256,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Generates a riveted dark gunmetal armored ordnance crate texture with diagonal
 * hazard stripe trim and stenciled weapon classification code.
 */
function makeSupplyCrateTex(device: pc.GraphicsDevice, spec: WeaponVisualSpec): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Base armored steel plate
    ctx.fillStyle = "#262C31";
    ctx.fillRect(0, 0, 512, 256);

    // Subtle brushed steel grain lines
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    for (let y = 0; y < 256; y += 4) {
      ctx.fillRect(0, y, 512, 1);
    }

    // Recessed center panel
    ctx.fillStyle = "#1E2328";
    ctx.fillRect(28, 28, 456, 152);
    ctx.strokeStyle = "#485159";
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, 456, 152);

    // Top accent bar
    ctx.fillStyle = spec.accentHex;
    ctx.fillRect(28, 28, 456, 14);

    // Bottom diagonal hazard stripe band
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 198, 512, 58);
    ctx.clip();
    ctx.fillStyle = "#181C20";
    ctx.fillRect(0, 198, 512, 58);
    ctx.fillStyle = spec.accentHex;
    for (let x = -60; x < 580; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.lineTo(x + 22, 256);
      ctx.lineTo(x + 56, 198);
      ctx.lineTo(x + 34, 198);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rivets around crate perimeter
    ctx.fillStyle = "#5F6973";
    for (let x = 22; x <= 490; x += 46) {
      ctx.beginPath();
      ctx.arc(x, 14, 4, 0, Math.PI * 2);
      ctx.arc(x, 190, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stenciled classification code
    ctx.fillStyle = "#D8DEE3";
    ctx.font = "700 22px 'Inter', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("IRON DRIFT · ORDNANCE", 48, 74);

    ctx.fillStyle = spec.accentHex;
    ctx.font = "800 84px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(spec.code, 256, 126);

    ctx.fillStyle = "#8D97A1";
    ctx.font = "700 18px 'Inter', system-ui, sans-serif";
    ctx.fillText(spec.label, 256, 166);
  }
  const tex = new pc.Texture(device, {
    width: 512,
    height: 256,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.anisotropy = 4;
  return tex;
}

interface MuzzleFlashSlot {
  group: pc.Entity;
  starA: pc.Entity;
  starB: pc.Entity;
  smoke: pc.Entity;
  light: pc.LightComponent;
  starMat: pc.StandardMaterial;
  smokeMat: pc.StandardMaterial;
  age: number;
  duration: number;
  isRocket: boolean;
  active: boolean;
}

interface ImpactSpark {
  entity: pc.Entity;
  vx: number;
  vy: number;
  vz: number;
}

interface ImpactBurstSlot {
  group: pc.Entity;
  flash: pc.Entity;
  dust: pc.Entity;
  sparks: ImpactSpark[];
  flashMat: pc.StandardMaterial;
  sparkMat: pc.StandardMaterial;
  dustMat: pc.StandardMaterial;
  age: number;
  duration: number;
  active: boolean;
}

interface RocketTrailPuff {
  entity: pc.Entity;
  age: number;
  life: number;
  active: boolean;
}

interface TrackedProjectilePos {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  kind: ProjectileState["kind"];
}

/**
 * Generates a sharp jagged multi-spike incandescent muzzle-flash starburst texture.
 */
function makeMuzzleStarTex(device: pc.GraphicsDevice): pc.Texture {
  const s = 128;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, s, s);
    ctx.translate(64, 64);
    const spikes = 7;
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 60);
    g.addColorStop(0.0, "rgba(255,255,245,1)");
    g.addColorStop(0.28, "rgba(255,215,110,0.95)");
    g.addColorStop(0.62, "rgba(255,105,18,0.55)");
    g.addColorStop(1.0, "rgba(255,40,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? 58 - (i % 4) * 6 : 16 + (i % 3) * 4;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new pc.Texture(device, {
    width: s,
    height: s,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(can);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Zero-allocation runtime object pool for combat projectiles, mines,
 * grounded military/foundry tactical supply-drop crates (distinct 3D payloads
 * with stenciled armor plating + vertical hologram beacon beams),
 * realistic gunfire VFX (stretched dual-layer tracers, muzzle blasts + smoke,
 * rocket exhaust trails, ballistic impact spark showers),
 * cinematic pickup claim bursts, and layered explosions.
 */
export class CombatVfxPool {
  private readonly bolts: pc.Entity[] = [];
  private readonly rockets: pc.Entity[] = [];
  private readonly muzzleFlashes: MuzzleFlashSlot[] = [];
  private readonly impacts: ImpactBurstSlot[] = [];
  private readonly rocketTrails: RocketTrailPuff[] = [];
  private readonly prevProjectiles = new Map<string, TrackedProjectilePos>();
  private rocketTrailCursor = 0;
  private trailEmitAccum = 0;
  private readonly mines: pc.Entity[] = [];
  private readonly mineHalos: pc.Entity[] = [];
  private readonly pickupRigs: PickupCrateRig[] = [];
  private readonly pickupClaims: ActivePickupClaim[] = [];
  private readonly explosions: ActiveExplosion[] = [];
  private readonly scorchDecals: BlastScorchDecal[] = [];
  private scorchCursor = 0;
  private readonly sharedMaterials: pc.StandardMaterial[] = [];
  private readonly ownedMeshes: pc.Mesh[] = [];
  private readonly ownedTextures: pc.Texture[] = [];

  private readonly boltMat: pc.StandardMaterial;
  private readonly boltCoreMat: pc.StandardMaterial;
  private readonly rocketBodyMat: pc.StandardMaterial;
  private readonly rocketFlameMat: pc.StandardMaterial;
  private readonly trailSmokeMat: pc.StandardMaterial;
  private readonly mineArmedMat: pc.StandardMaterial;
  private readonly mineIdleMat: pc.StandardMaterial;
  private readonly crateSteelDarkMat: pc.StandardMaterial;
  private readonly crateSteelMidMat: pc.StandardMaterial;
  private readonly crateCopperMat: pc.StandardMaterial;
  private readonly crateBodyMats = new Map<string, pc.StandardMaterial>();
  private readonly crateStripMats = new Map<string, pc.StandardMaterial>();

  private animTime = 0;
  private bloomEmissiveEnabled = true;

  constructor(app: pc.Application) {
    const dev = app.graphicsDevice;

    const fireTex = makeTurbulentBlastTex(dev);
    const scorchTex = makeBlastScorchTex(dev);
    const electricTex = makeElectricDomeTex(dev);
    const smokeTex = makeRadialSoftTex(dev, "rgba(56,54,52,0.78)", "rgba(28,26,26,0.42)");
    const beamTex = makeBeamGradientTex(dev);
    const muzzleTex = makeMuzzleStarTex(dev);
    this.ownedTextures.push(fireTex, scorchTex, electricTex, smokeTex, beamTex, muzzleTex);

    this.boltMat = makeGlowMat("#FFB940", "#FF7B1A", 5.2, true);
    this.boltCoreMat = makeGlowMat("#FFFFFF", "#FFF8D8", 9.5, true);
    this.rocketBodyMat = makeGlowMat("#40464E", "#E87532", 0.55);
    this.rocketFlameMat = makeGlowMat("#FFE6B3", "#FF7B1A", 3.6, true);
    this.trailSmokeMat = new pc.StandardMaterial();
    this.trailSmokeMat.diffuse = new pc.Color(0.58, 0.58, 0.6);
    this.trailSmokeMat.emissive = new pc.Color(0.18, 0.16, 0.15);
    this.trailSmokeMat.opacityMap = smokeTex;
    this.trailSmokeMat.opacityMapChannel = "a";
    this.trailSmokeMat.opacity = 0.42;
    this.trailSmokeMat.blendType = pc.BLEND_NORMAL;
    this.trailSmokeMat.depthWrite = false;
    this.trailSmokeMat.cull = pc.CULLFACE_NONE;
    this.trailSmokeMat.update();
    this.mineArmedMat = makeGlowMat("#E44949", "#FF2424", 3.2);
    this.mineIdleMat = makeGlowMat("#4D545C", "#E87532", 0.7);
    this.crateSteelDarkMat = makeMetalMat("#1F2429", 0.78, 0.42);
    this.crateSteelMidMat = makeMetalMat("#464F59", 0.82, 0.54);
    this.crateCopperMat = makeMetalMat("#B87333", 0.88, 0.62);

    this.sharedMaterials.push(
      this.boltMat,
      this.boltCoreMat,
      this.rocketBodyMat,
      this.rocketFlameMat,
      this.trailSmokeMat,
      this.mineArmedMat,
      this.mineIdleMat,
      this.crateSteelDarkMat,
      this.crateSteelMidMat,
      this.crateCopperMat
    );

    // Pre-generate stenciled armor crate textures & matching recessed LED strip materials
    for (const [id, spec] of Object.entries(WEAPON_VISUAL_SPECS)) {
      const tex = makeSupplyCrateTex(dev, spec);
      this.ownedTextures.push(tex);
      const bodyMat = new pc.StandardMaterial();
      bodyMat.diffuseMap = tex;
      bodyMat.metalness = 0.58;
      bodyMat.gloss = 0.48;
      bodyMat.useMetalness = true;
      bodyMat.update();
      this.crateBodyMats.set(id, bodyMat);
      this.sharedMaterials.push(bodyMat);

      const stripMat = makeGlowMat(spec.accentHex, spec.accentHex, 2.2);
      this.crateStripMats.set(id, stripMat);
      this.sharedMaterials.push(stripMat);
    }

    // Exact ring meshes (zero uniform-scale torus bloat)
    const shockwaveMesh = pc.createTorus(dev, { ringRadius: 1.0, tubeRadius: 0.09, segments: 40, sides: 10 });
    const claimRingMesh = pc.createTorus(dev, { ringRadius: 1.0, tubeRadius: 0.055, segments: 36, sides: 8 });
    const mineHaloMesh = pc.createTorus(dev, { ringRadius: 0.72, tubeRadius: 0.035, segments: 24, sides: 8 });
    const coilRingMesh = pc.createTorus(dev, { ringRadius: 0.16, tubeRadius: 0.025, segments: 20, sides: 8 });
    this.ownedMeshes.push(shockwaveMesh, claimRingMesh, mineHaloMesh, coilRingMesh);

    // Preallocate stretched dual-layer incandescent autocannon tracer rounds (48)
    for (let i = 0; i < 48; i++) {
      const group = new pc.Entity(`vfx-bolt-${i}`);
      const outer = new pc.Entity(`vfx-bolt-outer-${i}`);
      outer.addComponent("render", { type: "capsule", material: this.boltMat, castShadows: false, receiveShadows: false });
      outer.setLocalScale(0.14, 2.35, 0.14);
      group.addChild(outer);

      const core = new pc.Entity(`vfx-bolt-core-${i}`);
      core.addComponent("render", { type: "capsule", material: this.boltCoreMat, castShadows: false, receiveShadows: false });
      core.setLocalScale(0.055, 1.55, 0.055);
      core.setLocalPosition(0, 0.25, 0);
      group.addChild(core);

      group.enabled = false;
      app.root.addChild(group);
      this.bolts.push(group);
    }

    // Preallocate muzzle flash starburst + point-light flash + gunsmoke puffs (16)
    for (let i = 0; i < 16; i++) {
      const group = new pc.Entity(`vfx-muzzle-${i}`);
      group.enabled = false;

      const starMat = new pc.StandardMaterial();
      starMat.diffuse = new pc.Color(0, 0, 0);
      starMat.emissive = new pc.Color(1, 0.78, 0.36);
      starMat.emissiveMap = muzzleTex;
      starMat.emissiveIntensity = 9.5;
      starMat.opacityMap = muzzleTex;
      starMat.opacityMapChannel = "a";
      starMat.opacity = 1.0;
      starMat.blendType = pc.BLEND_ADDITIVEALPHA;
      starMat.depthWrite = false;
      starMat.cull = pc.CULLFACE_NONE;
      starMat.update();

      const smokeMat = new pc.StandardMaterial();
      smokeMat.diffuse = new pc.Color(0.56, 0.54, 0.52);
      smokeMat.emissive = new pc.Color(0.16, 0.12, 0.09);
      smokeMat.opacityMap = smokeTex;
      smokeMat.opacityMapChannel = "a";
      smokeMat.opacity = 0.5;
      smokeMat.blendType = pc.BLEND_NORMAL;
      smokeMat.depthWrite = false;
      smokeMat.cull = pc.CULLFACE_NONE;
      smokeMat.update();

      const starA = new pc.Entity(`vfx-muzzle-a-${i}`);
      starA.addComponent("render", { type: "plane", material: starMat, castShadows: false, receiveShadows: false });
      starA.setLocalEulerAngles(90, 0, 0);
      group.addChild(starA);

      const starB = new pc.Entity(`vfx-muzzle-b-${i}`);
      starB.addComponent("render", { type: "plane", material: starMat, castShadows: false, receiveShadows: false });
      starB.setLocalEulerAngles(0, 0, 90);
      group.addChild(starB);

      const smoke = new pc.Entity(`vfx-muzzle-smoke-${i}`);
      smoke.addComponent("render", { type: "sphere", material: smokeMat, castShadows: false, receiveShadows: false });
      group.addChild(smoke);

      const lightEntity = new pc.Entity(`vfx-muzzle-light-${i}`);
      lightEntity.addComponent("light", {
        type: "point",
        color: new pc.Color(1, 0.72, 0.28),
        intensity: 0,
        range: 13,
        castShadows: false
      });
      group.addChild(lightEntity);

      app.root.addChild(group);
      this.muzzleFlashes.push({
        group,
        starA,
        starB,
        smoke,
        light: lightEntity.light!,
        starMat,
        smokeMat,
        age: 0,
        duration: 0.22,
        isRocket: false,
        active: false
      });
    }

    // Preallocate ballistic ricochet impact spark showers + dust puffs (14)
    for (let i = 0; i < 14; i++) {
      const group = new pc.Entity(`vfx-impact-${i}`);
      group.enabled = false;

      const flashMat = new pc.StandardMaterial();
      flashMat.diffuse = new pc.Color(0, 0, 0);
      flashMat.emissive = new pc.Color(1, 0.8, 0.35);
      flashMat.emissiveMap = muzzleTex;
      flashMat.emissiveIntensity = 8.0;
      flashMat.opacityMap = muzzleTex;
      flashMat.opacityMapChannel = "a";
      flashMat.opacity = 1.0;
      flashMat.blendType = pc.BLEND_ADDITIVEALPHA;
      flashMat.depthWrite = false;
      flashMat.cull = pc.CULLFACE_NONE;
      flashMat.update();

      const sparkMat = new pc.StandardMaterial();
      sparkMat.diffuse = new pc.Color(0, 0, 0);
      sparkMat.emissive = new pc.Color(1, 0.65, 0.2);
      sparkMat.emissiveIntensity = 7.5;
      sparkMat.opacity = 1.0;
      sparkMat.blendType = pc.BLEND_ADDITIVEALPHA;
      sparkMat.depthWrite = false;
      sparkMat.update();

      const dustMat = new pc.StandardMaterial();
      dustMat.diffuse = new pc.Color(0.42, 0.4, 0.38);
      dustMat.opacityMap = smokeTex;
      dustMat.opacityMapChannel = "a";
      dustMat.opacity = 0.55;
      dustMat.blendType = pc.BLEND_NORMAL;
      dustMat.depthWrite = false;
      dustMat.cull = pc.CULLFACE_NONE;
      dustMat.update();

      const flash = new pc.Entity(`vfx-imp-flash-${i}`);
      flash.addComponent("render", { type: "plane", material: flashMat, castShadows: false, receiveShadows: false });
      flash.setLocalEulerAngles(90, 0, 0);
      group.addChild(flash);

      const dust = new pc.Entity(`vfx-imp-dust-${i}`);
      dust.addComponent("render", { type: "sphere", material: dustMat, castShadows: false, receiveShadows: false });
      group.addChild(dust);

      const sparks: ImpactSpark[] = [];
      for (let s = 0; s < 8; s++) {
        const sp = new pc.Entity(`vfx-imp-spark-${i}-${s}`);
        sp.addComponent("render", { type: "box", material: sparkMat, castShadows: false, receiveShadows: false });
        sp.setLocalScale(0.045, 0.045, 0.38);
        group.addChild(sp);
        sparks.push({ entity: sp, vx: 0, vy: 0, vz: 0 });
      }

      app.root.addChild(group);
      this.impacts.push({
        group,
        flash,
        dust,
        sparks,
        flashMat,
        sparkMat,
        dustMat,
        age: 0,
        duration: 0.34,
        active: false
      });
    }

    // Preallocate rocket exhaust smoke trail puffs (32)
    for (let i = 0; i < 32; i++) {
      const p = new pc.Entity(`vfx-rkt-trail-${i}`);
      p.addComponent("render", { type: "sphere", material: this.trailSmokeMat, castShadows: false, receiveShadows: false });
      p.enabled = false;
      app.root.addChild(p);
      this.rocketTrails.push({ entity: p, age: 0, life: 0.45, active: false });
    }

    // Preallocate homing rockets with glowing thruster tail (12)
    for (let i = 0; i < 12; i++) {
      const group = new pc.Entity(`vfx-rocket-${i}`);
      const body = new pc.Entity(`vfx-rocket-body-${i}`);
      body.addComponent("render", { type: "capsule", material: this.rocketBodyMat, castShadows: true });
      body.setLocalScale(0.28, 1.05, 0.28);
      group.addChild(body);

      const flame = new pc.Entity(`vfx-rocket-flame-${i}`);
      flame.addComponent("render", { type: "cone", material: this.rocketFlameMat, castShadows: false });
      flame.setLocalPosition(0, -0.78, 0);
      flame.setLocalEulerAngles(180, 0, 0);
      flame.setLocalScale(0.28, 0.9, 0.28);
      group.addChild(flame);

      group.enabled = false;
      app.root.addChild(group);
      this.rockets.push(group);
    }

    // Preallocate proximity mines with pulsing arming halo ring (16)
    for (let i = 0; i < 16; i++) {
      const group = new pc.Entity(`vfx-mine-${i}`);
      const disc = new pc.Entity(`vfx-mine-disc-${i}`);
      disc.addComponent("render", { type: "cylinder", material: this.mineIdleMat, castShadows: true });
      disc.setLocalScale(1.12, 0.28, 1.12);
      group.addChild(disc);

      const halo = new pc.Entity(`vfx-mine-halo-${i}`);
      halo.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mineHaloMesh, this.mineIdleMat)],
        castShadows: false,
        receiveShadows: false
      });
      halo.setLocalPosition(0, 0.08, 0);
      group.addChild(halo);

      group.enabled = false;
      app.root.addChild(group);
      this.mines.push(group);
      this.mineHalos.push(halo);
    }

    // Preallocate 8 multi-part tactical military/foundry ordnance supply drops
    for (let i = 0; i < 8; i++) {
      const root = new pc.Entity(`vfx-supply-root-${i}`);
      const crateBody = new pc.Entity(`vfx-supply-crate-${i}`);
      root.addChild(crateBody);

      const defaultBodyMat = this.crateBodyMats.get("homing_rocket")!;
      const defaultStripMat = this.crateStripMats.get("homing_rocket")!;

      // Armored main case
      const bodyEntity = new pc.Entity(`vfx-crate-body-${i}`);
      bodyEntity.addComponent("render", {
        type: "box",
        material: defaultBodyMat,
        castShadows: true,
        receiveShadows: true
      });
      bodyEntity.setLocalScale(1.36, 0.56, 0.92);
      crateBody.addChild(bodyEntity);

      // Heavy steel reinforcement corner bumpers & skids
      const baseSkid = new pc.Entity(`vfx-crate-skid-${i}`);
      baseSkid.addComponent("render", { type: "box", material: this.crateSteelDarkMat, castShadows: true });
      baseSkid.setLocalPosition(0, -0.32, 0);
      baseSkid.setLocalScale(1.44, 0.08, 1.0);
      crateBody.addChild(baseSkid);

      const topFrame = new pc.Entity(`vfx-crate-top-${i}`);
      topFrame.addComponent("render", { type: "box", material: this.crateSteelMidMat, castShadows: true });
      topFrame.setLocalPosition(0, 0.3, 0);
      topFrame.setLocalScale(1.42, 0.07, 0.98);
      crateBody.addChild(topFrame);

      const corners: ReadonlyArray<[number, number]> = [
        [-0.68, -0.46],
        [0.68, -0.46],
        [-0.68, 0.46],
        [0.68, 0.46]
      ];
      for (let c = 0; c < corners.length; c++) {
        const [cx, cz] = corners[c]!;
        const post = new pc.Entity(`vfx-crate-corner-${i}-${c}`);
        post.addComponent("render", { type: "box", material: this.crateSteelDarkMat, castShadows: false });
        post.setLocalPosition(cx, 0, cz);
        post.setLocalScale(0.11, 0.66, 0.11);
        crateBody.addChild(post);
      }

      // Recessed color-coded tactical LED strips along both sides
      const stripFront = new pc.Entity(`vfx-crate-strip-f-${i}`);
      stripFront.addComponent("render", { type: "box", material: defaultStripMat, castShadows: false });
      stripFront.setLocalPosition(0, 0.23, 0.49);
      stripFront.setLocalScale(1.12, 0.055, 0.04);
      crateBody.addChild(stripFront);

      const stripBack = new pc.Entity(`vfx-crate-strip-b-${i}`);
      stripBack.addComponent("render", { type: "box", material: defaultStripMat, castShadows: false });
      stripBack.setLocalPosition(0, 0.23, -0.49);
      stripBack.setLocalScale(1.12, 0.055, 0.04);
      crateBody.addChild(stripBack);

      // Distinct 3D tactical payloads mounted on top of the armored case
      const payloads = this.buildPayloadVariants(i, crateBody, coilRingMesh);

      // Vertical translucent hologram light column rising from the dock pad
      const beamMat = new pc.StandardMaterial();
      beamMat.diffuse = new pc.Color(0, 0, 0);
      beamMat.emissive = new pc.Color().fromString("#E87532");
      beamMat.emissiveMap = beamTex;
      beamMat.emissiveIntensity = 1.05;
      beamMat.opacityMap = beamTex;
      beamMat.opacityMapChannel = "a";
      beamMat.opacity = 0.28;
      beamMat.blendType = pc.BLEND_ADDITIVEALPHA;
      beamMat.depthWrite = false;
      beamMat.cull = pc.CULLFACE_NONE;
      beamMat.update();
      this.sharedMaterials.push(beamMat);

      const beaconBeam = new pc.Entity(`vfx-supply-beam-${i}`);
      beaconBeam.addComponent("render", {
        type: "cylinder",
        material: beamMat,
        castShadows: false,
        receiveShadows: false
      });
      beaconBeam.setLocalPosition(0, 1.55, 0);
      beaconBeam.setLocalScale(1.45, 3.0, 1.45);
      root.addChild(beaconBeam);

      app.root.addChild(root);
      this.pickupRigs.push({
        root,
        crateBody,
        bodyEntity,
        stripFront,
        stripBack,
        beaconBeam,
        beamMat,
        payloads
      });
    }

    // Preallocate 6 cinematic pickup claim bursts (ring + transfer pillar + 10 sparks + light flash)
    for (let i = 0; i < 6; i++) {
      const group = new pc.Entity(`vfx-claim-group-${i}`);
      group.enabled = false;

      const ringMat = new pc.StandardMaterial();
      ringMat.diffuse = new pc.Color(0, 0, 0);
      ringMat.emissive = new pc.Color(1, 0.55, 0.15);
      ringMat.emissiveIntensity = 2.6;
      ringMat.opacity = 0.92;
      ringMat.blendType = pc.BLEND_ADDITIVEALPHA;
      ringMat.depthWrite = false;
      ringMat.update();

      const pillarMat = new pc.StandardMaterial();
      pillarMat.diffuse = new pc.Color(0, 0, 0);
      pillarMat.emissive = new pc.Color(1, 0.6, 0.2);
      pillarMat.emissiveMap = beamTex;
      pillarMat.emissiveIntensity = 2.2;
      pillarMat.opacityMap = beamTex;
      pillarMat.opacityMapChannel = "a";
      pillarMat.opacity = 0.85;
      pillarMat.blendType = pc.BLEND_ADDITIVEALPHA;
      pillarMat.depthWrite = false;
      pillarMat.cull = pc.CULLFACE_NONE;
      pillarMat.update();

      const sparkMat = new pc.StandardMaterial();
      sparkMat.diffuse = new pc.Color(0, 0, 0);
      sparkMat.emissive = new pc.Color(1, 0.72, 0.25);
      sparkMat.emissiveIntensity = 3.2;
      sparkMat.opacity = 1.0;
      sparkMat.blendType = pc.BLEND_ADDITIVEALPHA;
      sparkMat.depthWrite = false;
      sparkMat.update();

      const ring = new pc.Entity(`vfx-claim-ring-${i}`);
      ring.addComponent("render", {
        meshInstances: [new pc.MeshInstance(claimRingMesh, ringMat)],
        castShadows: false,
        receiveShadows: false
      });
      ring.setLocalPosition(0, 0.16, 0);
      group.addChild(ring);

      const pillar = new pc.Entity(`vfx-claim-pillar-${i}`);
      pillar.addComponent("render", {
        type: "cylinder",
        material: pillarMat,
        castShadows: false,
        receiveShadows: false
      });
      pillar.setLocalPosition(0, 2.2, 0);
      pillar.setLocalScale(1.2, 4.4, 1.2);
      group.addChild(pillar);

      const lightEntity = new pc.Entity(`vfx-claim-light-${i}`);
      lightEntity.addComponent("light", {
        type: "point",
        color: new pc.Color(1, 0.55, 0.15),
        intensity: 0,
        range: 14,
        castShadows: false
      });
      lightEntity.setLocalPosition(0, 1.2, 0);
      group.addChild(lightEntity);

      const sparks: PickupSpark[] = [];
      for (let s = 0; s < 10; s++) {
        const spark = new pc.Entity(`vfx-claim-spark-${i}-${s}`);
        spark.addComponent("render", {
          type: "box",
          material: sparkMat,
          castShadows: false,
          receiveShadows: false
        });
        spark.setLocalScale(0.11, 0.11, 0.42);
        group.addChild(spark);
        sparks.push({ entity: spark, vx: 0, vy: 0, vz: 0 });
      }

      app.root.addChild(group);
      this.pickupClaims.push({
        group,
        ring,
        pillar,
        light: lightEntity.light!,
        sparks,
        ringMat,
        pillarMat,
        sparkMat,
        age: 0,
        duration: 0.56,
        active: false
      });
    }

    // Persistent cooling blast scorch crater decal pool (16 — arena shows real battle scars!)
    for (let i = 0; i < 16; i++) {
      const mat = new pc.StandardMaterial();
      mat.diffuse = new pc.Color(1, 1, 1);
      mat.diffuseMap = scorchTex;
      mat.opacityMap = scorchTex;
      mat.opacityMapChannel = "a";
      mat.opacity = 0.0;
      mat.blendType = pc.BLEND_NORMAL;
      mat.depthWrite = false;
      mat.useLighting = false;
      mat.useFog = true;
      mat.update();
      const e = new pc.Entity(`vfx-scorch-${i}`);
      e.addComponent("render", { type: "plane", material: mat, castShadows: false, receiveShadows: false });
      e.enabled = false;
      app.root.addChild(e);
      this.scorchDecals.push({ entity: e, mat, age: 0, life: 24, active: false });
    }

    // Preallocate Hollywood-grade layered explosions (18):
    // white-hot flash core + turbulent fireball + Mach energy ring + ground dust pressure wave +
    // electric EMP dome + 3-puff curling dark smoke column + 10 tumbling hot debris shards + real point light
    for (let i = 0; i < 18; i++) {
      const group = new pc.Entity(`vfx-exp-group-${i}`);
      group.enabled = false;

      const flashMat = new pc.StandardMaterial();
      flashMat.diffuse = new pc.Color(0, 0, 0);
      flashMat.emissive = new pc.Color(1, 0.96, 0.85);
      flashMat.emissiveIntensity = 12.0;
      flashMat.opacity = 1.0;
      flashMat.blendType = pc.BLEND_ADDITIVEALPHA;
      flashMat.depthWrite = false;
      flashMat.update();

      const coreMat = new pc.StandardMaterial();
      coreMat.diffuse = new pc.Color(1, 0.52, 0.14);
      coreMat.emissive = new pc.Color(1, 0.45, 0.1);
      coreMat.emissiveMap = fireTex;
      coreMat.emissiveIntensity = 5.2;
      coreMat.opacityMap = fireTex;
      coreMat.opacityMapChannel = "a";
      coreMat.blendType = pc.BLEND_ADDITIVEALPHA;
      coreMat.depthWrite = false;
      coreMat.update();

      const ringMat = new pc.StandardMaterial();
      ringMat.diffuse = new pc.Color(1, 0.65, 0.25);
      ringMat.emissive = new pc.Color(1, 0.58, 0.18);
      ringMat.emissiveIntensity = 5.8;
      ringMat.opacity = 0.92;
      ringMat.blendType = pc.BLEND_ADDITIVEALPHA;
      ringMat.depthWrite = false;
      ringMat.update();

      const dustRingMat = new pc.StandardMaterial();
      dustRingMat.diffuse = new pc.Color(0.46, 0.4, 0.34);
      dustRingMat.opacity = 0.65;
      dustRingMat.blendType = pc.BLEND_NORMAL;
      dustRingMat.depthWrite = false;
      dustRingMat.update();

      const domeMat = new pc.StandardMaterial();
      domeMat.diffuse = new pc.Color(0, 0, 0);
      domeMat.emissive = new pc.Color(0.28, 0.84, 1.0);
      domeMat.emissiveMap = electricTex;
      domeMat.emissiveIntensity = 6.2;
      domeMat.opacityMap = electricTex;
      domeMat.opacityMapChannel = "a";
      domeMat.opacity = 0.85;
      domeMat.blendType = pc.BLEND_ADDITIVEALPHA;
      domeMat.depthWrite = false;
      domeMat.cull = pc.CULLFACE_NONE;
      domeMat.update();

      const smokeMat = new pc.StandardMaterial();
      smokeMat.diffuse = new pc.Color(0.18, 0.16, 0.15);
      smokeMat.opacityMap = smokeTex;
      smokeMat.opacityMapChannel = "a";
      smokeMat.opacity = 0.72;
      smokeMat.blendType = pc.BLEND_NORMAL;
      smokeMat.depthWrite = false;
      smokeMat.cull = pc.CULLFACE_NONE;
      smokeMat.update();

      const debrisMat = new pc.StandardMaterial();
      debrisMat.diffuse = new pc.Color(0.22, 0.16, 0.12);
      debrisMat.emissive = new pc.Color(1.0, 0.48, 0.12);
      debrisMat.emissiveIntensity = 6.5;
      debrisMat.metalness = 0.75;
      debrisMat.gloss = 0.62;
      debrisMat.useMetalness = true;
      debrisMat.update();

      const flashCore = new pc.Entity(`vfx-exp-flash-${i}`);
      flashCore.addComponent("render", { type: "sphere", material: flashMat, castShadows: false, receiveShadows: false });
      group.addChild(flashCore);

      const core = new pc.Entity(`vfx-exp-core-${i}`);
      core.addComponent("render", { type: "sphere", material: coreMat, castShadows: false, receiveShadows: false });
      group.addChild(core);

      const ring = new pc.Entity(`vfx-exp-ring-${i}`);
      ring.addComponent("render", {
        meshInstances: [new pc.MeshInstance(shockwaveMesh, ringMat)],
        castShadows: false,
        receiveShadows: false
      });
      ring.setLocalPosition(0, -0.25, 0);
      group.addChild(ring);

      const dustRing = new pc.Entity(`vfx-exp-dustring-${i}`);
      dustRing.addComponent("render", {
        meshInstances: [new pc.MeshInstance(shockwaveMesh, dustRingMat)],
        castShadows: false,
        receiveShadows: false
      });
      dustRing.setLocalPosition(0, -0.38, 0);
      group.addChild(dustRing);

      const dome = new pc.Entity(`vfx-exp-dome-${i}`);
      dome.addComponent("render", { type: "sphere", material: domeMat, castShadows: false, receiveShadows: false });
      dome.enabled = false;
      group.addChild(dome);

      const smokeA = new pc.Entity(`vfx-exp-smoke-a-${i}`);
      smokeA.addComponent("render", { type: "sphere", material: smokeMat, castShadows: false, receiveShadows: false });
      group.addChild(smokeA);

      const smokeB = new pc.Entity(`vfx-exp-smoke-b-${i}`);
      smokeB.addComponent("render", { type: "sphere", material: smokeMat, castShadows: false, receiveShadows: false });
      group.addChild(smokeB);

      const smokeC = new pc.Entity(`vfx-exp-smoke-c-${i}`);
      smokeC.addComponent("render", { type: "sphere", material: smokeMat, castShadows: false, receiveShadows: false });
      group.addChild(smokeC);

      const lightEntity = new pc.Entity(`vfx-exp-light-${i}`);
      lightEntity.addComponent("light", {
        type: "point",
        color: new pc.Color(1.0, 0.56, 0.16),
        intensity: 0,
        range: 34,
        castShadows: false
      });
      lightEntity.setLocalPosition(0, 1.4, 0);
      group.addChild(lightEntity);

      const debris: BlastDebris[] = [];
      for (let d = 0; d < 10; d++) {
        const piece = new pc.Entity(`vfx-exp-debris-${i}-${d}`);
        piece.addComponent("render", { type: "box", material: debrisMat, castShadows: true, receiveShadows: false });
        piece.setLocalScale(0.24, 0.12, 0.42);
        group.addChild(piece);
        debris.push({
          entity: piece,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry: 0,
          rotSpeedX: 0,
          rotSpeedY: 0
        });
      }

      app.root.addChild(group);
      this.explosions.push({
        group,
        flashCore,
        core,
        ring,
        dustRing,
        dome,
        smokeA,
        smokeB,
        smokeC,
        light: lightEntity.light!,
        debris,
        flashMat,
        coreMat,
        ringMat,
        dustRingMat,
        domeMat,
        smokeMat,
        debrisMat,
        isElectric: false,
        age: 0,
        duration: 0.72,
        maxScale: 6,
        baseLightIntensity: 22,
        active: false
      });
    }
  }

  private buildPayloadVariants(
    idx: number,
    parent: pc.Entity,
    coilRingMesh: pc.Mesh
  ): Record<PickupPayloadKind, pc.Entity> {
    const rocket = new pc.Entity(`vfx-payload-rocket-${idx}`);
    for (const side of [-0.22, 0.22]) {
      const tube = new pc.Entity(`vfx-rkt-tube-${idx}-${side}`);
      tube.addComponent("render", { type: "cylinder", material: this.crateSteelMidMat, castShadows: true });
      tube.setLocalPosition(0, 0.48, side);
      tube.setLocalEulerAngles(0, 0, 90);
      tube.setLocalScale(0.22, 0.92, 0.22);
      rocket.addChild(tube);

      const cone = new pc.Entity(`vfx-rkt-cone-${idx}-${side}`);
      cone.addComponent("render", { type: "cone", material: this.crateStripMats.get("homing_rocket")!, castShadows: false });
      cone.setLocalPosition(0.56, 0.48, side);
      cone.setLocalEulerAngles(0, 0, -90);
      cone.setLocalScale(0.21, 0.28, 0.21);
      rocket.addChild(cone);
    }
    parent.addChild(rocket);

    const mine = new pc.Entity(`vfx-payload-mine-${idx}`);
    const disc = new pc.Entity(`vfx-mine-top-${idx}`);
    disc.addComponent("render", { type: "cylinder", material: this.crateSteelDarkMat, castShadows: true });
    disc.setLocalPosition(0, 0.42, 0);
    disc.setLocalScale(0.76, 0.18, 0.76);
    mine.addChild(disc);
    const dome = new pc.Entity(`vfx-mine-dome-${idx}`);
    dome.addComponent("render", { type: "sphere", material: this.crateStripMats.get("proximity_mine")!, castShadows: false });
    dome.setLocalPosition(0, 0.54, 0);
    dome.setLocalScale(0.28, 0.16, 0.28);
    mine.addChild(dome);
    mine.enabled = false;
    parent.addChild(mine);

    const coil = new pc.Entity(`vfx-payload-coil-${idx}`);
    const rod = new pc.Entity(`vfx-coil-rod-${idx}`);
    rod.addComponent("render", { type: "cylinder", material: this.crateCopperMat, castShadows: true });
    rod.setLocalPosition(0, 0.62, 0);
    rod.setLocalScale(0.14, 0.58, 0.14);
    coil.addChild(rod);
    for (const ry of [0.5, 0.64, 0.78]) {
      const cr = new pc.Entity(`vfx-coil-ring-${idx}-${ry}`);
      cr.addComponent("render", {
        meshInstances: [new pc.MeshInstance(coilRingMesh, this.crateStripMats.get("emp")!)],
        castShadows: false
      });
      cr.setLocalPosition(0, ry, 0);
      coil.addChild(cr);
    }
    coil.enabled = false;
    parent.addChild(coil);

    const repair = new pc.Entity(`vfx-payload-repair-${idx}`);
    const repMat = this.crateStripMats.get("nano_repair")!;
    const crossA = new pc.Entity(`vfx-rep-a-${idx}`);
    crossA.addComponent("render", { type: "box", material: repMat, castShadows: false });
    crossA.setLocalPosition(0, 0.54, 0);
    crossA.setLocalScale(0.62, 0.18, 0.18);
    repair.addChild(crossA);
    const crossB = new pc.Entity(`vfx-rep-b-${idx}`);
    crossB.addComponent("render", { type: "box", material: repMat, castShadows: false });
    crossB.setLocalPosition(0, 0.54, 0);
    crossB.setLocalScale(0.18, 0.18, 0.62);
    repair.addChild(crossB);
    repair.enabled = false;
    parent.addChild(repair);

    const shield = new pc.Entity(`vfx-payload-shield-${idx}`);
    const shPlate = new pc.Entity(`vfx-shd-plate-${idx}`);
    shPlate.addComponent("render", { type: "cylinder", material: this.crateStripMats.get("aegis_shield")!, castShadows: false });
    shPlate.setLocalPosition(0, 0.56, 0);
    shPlate.setLocalScale(0.58, 0.12, 0.58);
    shield.addChild(shPlate);
    shield.enabled = false;
    parent.addChild(shield);

    const orbital = new pc.Entity(`vfx-payload-orbital-${idx}`);
    const dish = new pc.Entity(`vfx-orb-dish-${idx}`);
    dish.addComponent("render", { type: "cone", material: this.crateStripMats.get("orbital_strike")!, castShadows: false });
    dish.setLocalPosition(0, 0.58, 0);
    dish.setLocalEulerAngles(180, 0, 0);
    dish.setLocalScale(0.6, 0.34, 0.6);
    orbital.addChild(dish);
    orbital.enabled = false;
    parent.addChild(orbital);

    const gravity = new pc.Entity(`vfx-payload-gravity-${idx}`);
    const core = new pc.Entity(`vfx-grv-core-${idx}`);
    core.addComponent("render", { type: "sphere", material: this.crateStripMats.get("gravity_pulse")!, castShadows: false });
    core.setLocalPosition(0, 0.58, 0);
    core.setLocalScale(0.36, 0.36, 0.36);
    gravity.addChild(core);
    gravity.enabled = false;
    parent.addChild(gravity);

    return { rocket, mine, coil, repair, shield, orbital, gravity };
  }

  /**
   * Triggers a realistic multi-layer claim burst whenever any vehicle picks up
   * a tactical ordnance supply crate (shockwave ring + magnetic light-transfer
   * pillar + 10 ballistic sparks + dynamic ground/fender point-light flash).
   */
  setBloomEmissiveEnabled(enabled: boolean): void {
    this.bloomEmissiveEnabled = enabled;
    this.boltMat.emissiveIntensity = enabled ? 6.8 : 4.2;
    this.boltMat.update();
    this.boltCoreMat.emissiveIntensity = enabled ? 11.5 : 6.0;
    this.boltCoreMat.update();
    this.rocketFlameMat.emissiveIntensity = enabled ? 9.8 : 3.6;
    this.rocketFlameMat.update();
    this.mineArmedMat.emissiveIntensity = enabled ? 5.8 : 3.2;
    this.mineArmedMat.update();
    for (const mat of this.crateStripMats.values()) {
      mat.emissiveIntensity = enabled ? 3.4 : 2.2;
      mat.update();
    }
  }

  /**
   * Triggers a realistic fiery muzzle flash, dynamic light burst on the hood/road,
   * and drifting barrel gunsmoke puff on every autocannon or homing rocket shot.
   */
  spawnMuzzleFlash(
    x: number,
    y: number,
    z: number,
    yawRad: number,
    kind: "autocannon" | "homing_rocket" = "autocannon"
  ): void {
    for (let i = 0; i < this.muzzleFlashes.length; i++) {
      const slot = this.muzzleFlashes[i];
      if (!slot || slot.active) continue;
      const isRocket = kind === "homing_rocket";
      slot.active = true;
      slot.age = 0;
      slot.duration = isRocket ? 0.36 : 0.22;
      slot.isRocket = isRocket;
      slot.group.setPosition(x, y, z);
      slot.group.setEulerAngles(0, (yawRad * 180) / Math.PI, 0);
      slot.group.enabled = true;
      const roll = Math.random() * 180;
      slot.starA.setLocalEulerAngles(90, roll, 0);
      slot.starB.setLocalEulerAngles(0, 90, roll);
      slot.starMat.emissiveIntensity = (this.bloomEmissiveEnabled ? 11.0 : 5.5) * (isRocket ? 1.35 : 1.0);
      slot.starMat.opacity = 1.0;
      slot.starMat.update();
      slot.smokeMat.opacity = isRocket ? 0.62 : 0.42;
      slot.smokeMat.update();
      slot.light.intensity = isRocket ? 10.5 : 5.8;
      slot.light.range = isRocket ? 18 : 12;
      return;
    }
  }

  /**
   * Triggers directional hot ricochet sparks, flash flare, and dust/armor chip puff
   * when any autocannon round or rocket impacts a car, wall, bunker, or terrain.
   */
  spawnImpact(x: number, y: number, z: number, hitVehicle = false): void {
    for (let i = 0; i < this.impacts.length; i++) {
      const slot = this.impacts[i];
      if (!slot || slot.active) continue;
      slot.active = true;
      slot.age = 0;
      slot.duration = hitVehicle ? 0.38 : 0.3;
      slot.group.setPosition(x, Math.max(0.18, y), z);
      slot.group.enabled = true;
      slot.flashMat.emissiveIntensity = this.bloomEmissiveEnabled ? 9.5 : 4.8;
      slot.flashMat.opacity = 1.0;
      slot.flashMat.update();
      slot.sparkMat.emissiveIntensity = this.bloomEmissiveEnabled ? 8.5 : 4.5;
      slot.sparkMat.opacity = 1.0;
      slot.sparkMat.update();
      slot.dustMat.diffuse.set(
        hitVehicle ? 0.25 : 0.52,
        hitVehicle ? 0.24 : 0.48,
        hitVehicle ? 0.26 : 0.44
      );
      slot.dustMat.opacity = hitVehicle ? 0.42 : 0.55;
      slot.dustMat.update();

      for (let s = 0; s < slot.sparks.length; s++) {
        const sp = slot.sparks[s]!;
        const ang = (s / slot.sparks.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const spd = (hitVehicle ? 8.5 : 6.0) + Math.random() * 6.5;
        sp.vx = Math.cos(ang) * spd;
        sp.vy = 2.6 + Math.random() * 5.2;
        sp.vz = Math.sin(ang) * spd;
        sp.entity.setLocalPosition(0, 0, 0);
        sp.entity.setLocalEulerAngles(0, (ang * 180) / Math.PI, 0);
      }
      return;
    }
  }

  /**
   * Appends active explosion / armed-mine light requests for ProximityLightPool.
   * Zero allocations beyond pushing pooled object descriptors when active.
   */
  collectDynamicLights(out: DynamicLightRequest[], mines: readonly MineState[]): void {
    for (let i = 0; i < this.explosions.length; i++) {
      const slot = this.explosions[i];
      if (!slot || !slot.active) continue;
      const t = slot.age / slot.duration;
      const pos = slot.group.getPosition();
      const c = slot.coreMat.emissive;
      out.push({
        x: pos.x,
        y: pos.y + 0.8,
        z: pos.z,
        r: c.r,
        g: c.g,
        b: c.b,
        intensity: (this.bloomEmissiveEnabled ? 7.5 : 3.2) * Math.max(0, 1 - t),
        range: 18 + slot.maxScale * 0.8,
        priority: 3
      });
    }
    for (let i = 0; i < mines.length; i++) {
      const m = mines[i];
      if (!m || !m.active || !m.armed) continue;
      out.push({
        x: m.x,
        y: m.y + 0.45,
        z: m.z,
        r: 1.0,
        g: 0.14,
        b: 0.12,
        intensity: 2.2,
        range: 8.5,
        priority: 1
      });
    }
  }

  spawnPickupClaim(x: number, y: number, z: number, weaponId: string | null | undefined): void {
    const spec = getWeaponSpec(weaponId);
    const col = new pc.Color().fromString(spec.accentHex);

    for (let i = 0; i < this.pickupClaims.length; i++) {
      const slot = this.pickupClaims[i];
      if (!slot || slot.active) continue;
      slot.active = true;
      slot.age = 0;
      slot.duration = 0.58;
      slot.group.setPosition(x, y, z);
      slot.group.enabled = true;

      slot.ringMat.emissive.copy(col);
      slot.ringMat.opacity = 0.92;
      slot.ringMat.update();

      slot.pillarMat.emissive.copy(col);
      slot.pillarMat.opacity = 0.85;
      slot.pillarMat.update();

      slot.sparkMat.emissive.copy(col);
      slot.sparkMat.opacity = 1.0;
      slot.sparkMat.update();

      slot.light.color.copy(col);
      slot.light.intensity = 10.5;
      slot.light.range = 20;

      for (let s = 0; s < slot.sparks.length; s++) {
        const sp = slot.sparks[s]!;
        const ang = (s / slot.sparks.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        const spd = 6.5 + Math.random() * 5.0;
        sp.vx = Math.cos(ang) * spd;
        sp.vy = 3.8 + Math.random() * 4.2;
        sp.vz = Math.sin(ang) * spd;
        sp.entity.setLocalPosition(0, 0.72, 0);
        sp.entity.setLocalEulerAngles(0, (ang * 180) / Math.PI, 0);
      }
      return;
    }
  }

  private spawnScorchDecal(x: number, y: number, z: number, radius: number): void {
    const slot = this.scorchDecals[this.scorchCursor];
    this.scorchCursor = (this.scorchCursor + 1) % this.scorchDecals.length;
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.life = 24;
    const size = Math.max(4.5, Math.min(13.5, radius * 1.48));
    slot.entity.setPosition(x, Math.max(0.028, y > 1.8 ? 2.53 : 0.028), z);
    slot.entity.setEulerAngles(0, Math.random() * 360, 0);
    slot.entity.setLocalScale(size, 1, size);
    slot.mat.opacity = 0.88;
    slot.mat.update();
    slot.entity.enabled = true;
  }

  spawnExplosion(evt: ExplosionEvent): void {
    for (let i = 0; i < this.explosions.length; i++) {
      const slot = this.explosions[i];
      if (!slot || slot.active) continue;

      const isElectric =
        evt.kind === "emp" || evt.kind === "tesla_arc" || evt.kind === "gravity_pulse";
      const isHeavyBlast =
        evt.kind === "rocket" || evt.kind === "mine" || evt.kind === "orbital_strike" || evt.kind === "vehicle_wreck";

      slot.active = true;
      slot.isElectric = isElectric;
      slot.age = 0;
      slot.duration =
        evt.kind === "vehicle_wreck"
          ? 1.15
          : evt.kind === "mine" || evt.kind === "rocket" || evt.kind === "orbital_strike"
            ? 0.96
            : isElectric
              ? 0.72
              : 0.65;
      slot.maxScale = evt.radius * (isElectric ? 2.05 : isHeavyBlast ? 1.85 : 1.55);
      slot.baseLightIntensity = evt.kind === "vehicle_wreck" ? 28 : isHeavyBlast ? 24 : 18;
      slot.group.setPosition(evt.x, evt.y, evt.z);
      slot.group.enabled = true;

      let r = 1.0;
      let g = 0.48;
      let b = 0.1;
      if (evt.kind === "emp" || evt.kind === "tesla_arc") {
        r = 0.24; g = 0.8; b = 1.0;
      } else if (evt.kind === "gravity_pulse") {
        r = 0.82; g = 0.26; b = 1.0;
      } else if (evt.kind === "orbital_strike") {
        r = 1.0; g = 0.84; b = 0.24;
      } else if (evt.kind === "vehicle_wreck") {
        r = 1.0; g = 0.28; b = 0.06;
      }

      slot.flashMat.emissive.set(isElectric ? r * 0.75 + 0.25 : 1.0, isElectric ? g * 0.75 + 0.25 : 0.95, isElectric ? 1.0 : 0.78);
      slot.flashMat.opacity = 1.0;
      slot.flashMat.update();

      slot.coreMat.diffuse.set(r, g, b);
      slot.coreMat.emissive.set(r, g, b);
      slot.coreMat.emissiveIntensity = this.bloomEmissiveEnabled ? 6.2 : 3.2;
      slot.coreMat.opacity = 1.0;
      slot.coreMat.update();

      slot.ringMat.diffuse.set(r, g, b);
      slot.ringMat.emissive.set(r, g, b);
      slot.ringMat.emissiveIntensity = this.bloomEmissiveEnabled ? 7.2 : 3.2;
      slot.ringMat.opacity = 0.96;
      slot.ringMat.update();

      slot.dustRingMat.opacity = isElectric ? 0.0 : 0.68;
      slot.dustRingMat.update();

      slot.dome.enabled = isElectric;
      slot.domeMat.emissive.set(r, g, b);
      slot.domeMat.opacity = isElectric ? 0.88 : 0.0;
      slot.domeMat.update();

      slot.smokeMat.opacity = isElectric ? 0.0 : 0.74;
      slot.smokeMat.update();

      slot.light.color.set(r, g, b);
      slot.light.intensity = slot.baseLightIntensity;
      slot.light.range = Math.max(26, evt.radius * 4.5);

      slot.debrisMat.emissive.set(r, g, b);
      slot.debrisMat.emissiveIntensity = this.bloomEmissiveEnabled ? 7.5 : 3.0;
      slot.debrisMat.update();

      for (let d = 0; d < slot.debris.length; d++) {
        const piece = slot.debris[d]!;
        piece.entity.enabled = isHeavyBlast || !isElectric;
        const ang = (d / slot.debris.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const spd = (isHeavyBlast ? 9.5 : 6.0) + Math.random() * 8.5;
        piece.vx = Math.cos(ang) * spd;
        piece.vy = 6.5 + Math.random() * 10.5;
        piece.vz = Math.sin(ang) * spd;
        piece.rx = Math.random() * 180;
        piece.ry = Math.random() * 180;
        piece.rotSpeedX = 280 + Math.random() * 380;
        piece.rotSpeedY = 220 + Math.random() * 340;
        piece.entity.setLocalPosition(0, 0.2, 0);
        const sc = 0.7 + Math.random() * 0.85;
        piece.entity.setLocalScale(0.22 * sc, 0.12 * sc, 0.42 * sc);
      }

      if (isHeavyBlast) {
        this.spawnScorchDecal(evt.x, evt.y, evt.z, evt.radius);
      }
      return;
    }
  }

  sync(
    projectiles: readonly ProjectileState[],
    mines: readonly MineState[],
    pickups: readonly PickupState[],
    dt: number
  ): void {
    this.animTime += dt;

    let boltIdx = 0;
    let rocketIdx = 0;
    const seenIds = new Set<string>();
    this.trailEmitAccum += dt;
    const emitRocketTrail = this.trailEmitAccum >= 0.032;
    if (emitRocketTrail) this.trailEmitAccum = 0;

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p || !p.active) continue;
      seenIds.add(p.id);

      const yawRad = Math.atan2(p.vx, p.vz);
      const yawDeg = (yawRad * 180) / Math.PI;

      // Auto-trigger realistic muzzle flash for newly spawned rounds (player, bots & remote players!)
      if (!this.prevProjectiles.has(p.id)) {
        this.spawnMuzzleFlash(
          p.x,
          p.y,
          p.z,
          yawRad,
          p.kind === "homing_rocket" ? "homing_rocket" : "autocannon"
        );
      }
      this.prevProjectiles.set(p.id, {
        x: p.x,
        y: p.y,
        z: p.z,
        vx: p.vx,
        vz: p.vz,
        kind: p.kind
      });

      if (p.kind === "autocannon" && boltIdx < this.bolts.length) {
        const e = this.bolts[boltIdx++];
        if (!e) continue;
        e.setPosition(p.x, p.y, p.z);
        e.setEulerAngles(90, yawDeg, 0);
        e.enabled = true;
      } else if (p.kind === "homing_rocket" && rocketIdx < this.rockets.length) {
        const e = this.rockets[rocketIdx++];
        if (!e) continue;
        e.setPosition(p.x, p.y, p.z);
        e.setEulerAngles(90, yawDeg, 0);
        e.enabled = true;
        if (emitRocketTrail) {
          const puff = this.rocketTrails[this.rocketTrailCursor];
          this.rocketTrailCursor = (this.rocketTrailCursor + 1) % this.rocketTrails.length;
          if (puff) {
            puff.active = true;
            puff.age = 0;
            puff.life = 0.48;
            puff.entity.setPosition(p.x, p.y, p.z);
            puff.entity.setLocalScale(0.55, 0.55, 0.55);
            puff.entity.enabled = true;
          }
        }
      }
    }

    // Any projectile that vanished since last frame triggers hot ricochet impact sparks!
    for (const [id, prev] of this.prevProjectiles.entries()) {
      if (!seenIds.has(id)) {
        if (prev.kind === "autocannon") {
          this.spawnImpact(prev.x, prev.y, prev.z, false);
        }
        this.prevProjectiles.delete(id);
      }
    }

    for (let i = boltIdx; i < this.bolts.length; i++) {
      const e = this.bolts[i];
      if (e) e.enabled = false;
    }
    for (let i = rocketIdx; i < this.rockets.length; i++) {
      const e = this.rockets[i];
      if (e) e.enabled = false;
    }

    // Animate muzzle flash starbursts + barrel gunsmoke
    for (let i = 0; i < this.muzzleFlashes.length; i++) {
      const slot = this.muzzleFlashes[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.light.intensity = 0;
        slot.group.enabled = false;
        continue;
      }
      const flashT = Math.min(1, slot.age / (slot.isRocket ? 0.11 : 0.065));
      const smokeT = slot.age / slot.duration;
      const baseStar = slot.isRocket ? 1.85 : 1.15;
      const starSc = flashT < 1 ? baseStar * (0.65 + (1 - flashT) * 0.75) : 0.001;
      slot.starA.setLocalScale(starSc, 1, starSc * 1.35);
      slot.starB.setLocalScale(starSc, 1, starSc * 1.35);
      slot.starMat.opacity = flashT < 1 ? 1 - flashT : 0;
      slot.starMat.update();
      slot.light.intensity =
        flashT < 1 ? (slot.isRocket ? 10.5 : 5.8) * (1 - flashT) * (1 - flashT) : 0;

      const smSc = (slot.isRocket ? 0.95 : 0.45) + smokeT * (slot.isRocket ? 1.45 : 0.75);
      slot.smoke.setLocalPosition(0, smokeT * 0.55, -smokeT * 0.35);
      slot.smoke.setLocalScale(smSc, smSc, smSc);
      slot.smokeMat.opacity = Math.max(0, (slot.isRocket ? 0.52 : 0.34) * (1 - smokeT));
      slot.smokeMat.update();
    }

    // Animate ballistic ricochet impact spark showers + dust puffs
    for (let i = 0; i < this.impacts.length; i++) {
      const slot = this.impacts[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.group.enabled = false;
        continue;
      }
      const t = slot.age / slot.duration;
      const fT = Math.min(1, slot.age / 0.085);
      const fSc = fT < 1 ? 0.95 * (1 - fT * 0.35) : 0.001;
      slot.flash.setLocalScale(fSc, 1, fSc);
      slot.flashMat.opacity = fT < 1 ? 1 - fT : 0;
      slot.flashMat.update();

      const dSc = 0.35 + t * 1.15;
      slot.dust.setLocalPosition(0, t * 0.45, 0);
      slot.dust.setLocalScale(dSc, dSc, dSc);
      slot.dustMat.opacity = Math.max(0, 0.48 * (1 - t));
      slot.dustMat.update();

      slot.sparkMat.opacity = Math.max(0, 1 - t * 1.15);
      slot.sparkMat.update();
      for (let s = 0; s < slot.sparks.length; s++) {
        const sp = slot.sparks[s]!;
        sp.vy -= 18.0 * dt;
        const pos = sp.entity.getLocalPosition();
        sp.entity.setLocalPosition(pos.x + sp.vx * dt, Math.max(-0.2, pos.y + sp.vy * dt), pos.z + sp.vz * dt);
        const sc = Math.max(0.02, 1 - t * 0.78);
        sp.entity.setLocalScale(0.045 * sc, 0.045 * sc, 0.42 * sc);
      }
    }

    // Animate rocket exhaust smoke trail puffs
    for (let i = 0; i < this.rocketTrails.length; i++) {
      const p = this.rocketTrails[i];
      if (!p || !p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.entity.enabled = false;
        continue;
      }
      const t = p.age / p.life;
      const sc = 0.5 + t * 1.85;
      p.entity.setLocalScale(sc, sc, sc);
    }

    let mineIdx = 0;
    const blink = Math.sin(this.animTime * 16) > 0;
    const minePulse = 0.85 + Math.sin(this.animTime * 10) * 0.25;
    for (let i = 0; i < mines.length && mineIdx < this.mines.length; i++) {
      const m = mines[i];
      if (!m || !m.active) continue;
      const e = this.mines[mineIdx];
      const halo = this.mineHalos[mineIdx];
      mineIdx++;
      if (!e || !halo) continue;
      e.setPosition(m.x, m.y, m.z);
      e.enabled = true;
      const disc = e.children[0] as pc.Entity | undefined;
      const targetMat = m.armed && blink ? this.mineArmedMat : this.mineIdleMat;
      if (disc?.render) disc.render.material = targetMat;
      if (halo.render?.meshInstances[0]) {
        halo.render.meshInstances[0].material = targetMat;
      }
      halo.setLocalScale(m.armed ? minePulse * 1.15 : 0.85, 1, m.armed ? minePulse * 1.15 : 0.85);
    }
    for (let i = mineIdx; i < this.mines.length; i++) {
      const e = this.mines[i];
      if (e) e.enabled = false;
    }

    // Grounded military/foundry tactical ordnance supply crates + subtle vertical beacon beam
    for (let i = 0; i < this.pickupRigs.length; i++) {
      const rig = this.pickupRigs[i];
      const p = pickups[i];
      if (!rig || !p) continue;
      rig.root.enabled = p.available;
      if (!p.available) continue;

      const spec = getWeaponSpec(p.weaponId);
      const bodyMat = this.crateBodyMats.get(p.weaponId) ?? this.crateBodyMats.get("homing_rocket")!;
      const stripMat = this.crateStripMats.get(p.weaponId) ?? this.crateStripMats.get("homing_rocket")!;

      if (rig.bodyEntity.render) rig.bodyEntity.render.material = bodyMat;
      if (rig.stripFront.render) rig.stripFront.render.material = stripMat;
      if (rig.stripBack.render) rig.stripBack.render.material = stripMat;

      for (const key of Object.keys(rig.payloads) as PickupPayloadKind[]) {
        rig.payloads[key].enabled = key === spec.payload;
      }

      const beamPulse = 0.2 + Math.sin(this.animTime * 3.0 + i * 0.9) * 0.08;
      rig.beamMat.emissive.fromString(spec.accentHex);
      rig.beamMat.opacity = beamPulse;
      rig.beamMat.update();

      rig.root.setPosition(p.x, p.y, p.z);
      // Weighty hydraulic hover & slow confident yaw (no tumble-spinning cartoon cube)
      const hoverY = 0.68 + Math.sin(this.animTime * 2.6 + i * 1.1) * 0.11;
      rig.crateBody.setLocalPosition(0, hoverY, 0);
      rig.crateBody.setLocalEulerAngles(0, (this.animTime * 38 + i * 45) % 360, 0);
    }

    // Animate active pickup claim bursts
    for (let i = 0; i < this.pickupClaims.length; i++) {
      const slot = this.pickupClaims[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.light.intensity = 0;
        slot.group.enabled = false;
        continue;
      }
      const t = slot.age / slot.duration;
      const easeOut = 1 - Math.pow(1 - t, 3);

      // Fast-expanding ground energy shockwave ring
      const rScale = 0.7 + easeOut * 4.8;
      slot.ring.setLocalScale(rScale, 0.5, rScale);
      slot.ringMat.opacity = Math.max(0, 0.92 * (1 - t));
      slot.ringMat.update();

      // Collapsing magnetic energy-transfer pillar
      const pWidth = Math.max(0.08, 1.35 * (1 - easeOut * 0.88));
      const pHeight = 2.6 + easeOut * 4.2;
      slot.pillar.setLocalPosition(0, pHeight * 0.5, 0);
      slot.pillar.setLocalScale(pWidth, pHeight, pWidth);
      slot.pillarMat.opacity = Math.max(0, 0.88 * (1 - t * 1.2));
      slot.pillarMat.update();

      // Brief point-light flash lighting asphalt & car rear fenders
      slot.light.intensity = Math.max(0, 4.6 * Math.pow(1 - t, 2.2));

      // Radial ballistic spark shards
      slot.sparkMat.opacity = Math.max(0, 1.0 - t * 1.25);
      slot.sparkMat.update();
      for (let s = 0; s < slot.sparks.length; s++) {
        const sp = slot.sparks[s]!;
        sp.vy -= 14.5 * dt;
        const pos = sp.entity.getLocalPosition();
        sp.entity.setLocalPosition(pos.x + sp.vx * dt, Math.max(0.08, pos.y + sp.vy * dt), pos.z + sp.vz * dt);
        const sc = Math.max(0.02, 1 - t * 0.8);
        sp.entity.setLocalScale(0.11 * sc, 0.11 * sc, 0.44 * sc);
      }
    }

    // Fade persistent ground blast scorch craters gradually over ~24s
    for (let i = 0; i < this.scorchDecals.length; i++) {
      const sc = this.scorchDecals[i];
      if (!sc || !sc.active) continue;
      sc.age += dt;
      if (sc.age >= sc.life) {
        sc.active = false;
        sc.entity.enabled = false;
        continue;
      }
      const rem = 1 - sc.age / sc.life;
      sc.mat.opacity = 0.88 * Math.min(1, rem * 2.2);
      sc.mat.update();
    }

    // Layered explosions: blinding white flash + turbulent fireball + Mach ring + ground dust wave +
    // electric EMP dome + 3-puff curling smoke column + tumbling hot shrapnel debris + real blast light
    for (let i = 0; i < this.explosions.length; i++) {
      const slot = this.explosions[i];
      if (!slot || !slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.light.intensity = 0;
        slot.group.enabled = false;
        continue;
      }
      const t = slot.age / slot.duration;
      const easeOut = 1 - Math.pow(1 - t, 3);

      // Blinding initial flash core (0..0.14s)
      const fT = Math.min(1, slot.age / 0.14);
      const fScale = fT < 1 ? 0.6 + slot.maxScale * 0.72 * fT : 0.001;
      slot.flashCore.setLocalScale(fScale, fScale * 0.88, fScale);
      slot.flashMat.opacity = fT < 1 ? (1 - fT) * (1 - fT) : 0;
      slot.flashMat.update();

      const coreScale = 0.55 + slot.maxScale * 1.02 * easeOut;
      slot.core.setLocalScale(coreScale, coreScale * 0.84, coreScale);
      slot.core.setLocalEulerAngles(0, slot.age * 95, 0);
      slot.coreMat.opacity = Math.max(0, 1.0 - t * 1.25);
      slot.coreMat.update();

      // Supersonic energy shockwave ring
      const ringScale = 0.5 + slot.maxScale * 1.72 * easeOut;
      slot.ring.setLocalScale(ringScale, 0.72, ringScale);
      slot.ringMat.opacity = Math.max(0, 0.96 * Math.pow(1 - t, 1.15));
      slot.ringMat.update();

      // Heavy ground sand/ash pressure wave ring sweeping outward
      if (!slot.isElectric) {
        const dRingScale = 0.6 + slot.maxScale * 1.95 * easeOut;
        slot.dustRing.setLocalScale(dRingScale, 1.1, dRingScale);
        slot.dustRingMat.opacity = Math.max(0, 0.68 * (1 - t));
        slot.dustRingMat.update();
      }

      // Expanding crackling EMP / electric plasma dome
      if (slot.isElectric) {
        const domeScale = 0.7 + slot.maxScale * 1.2 * easeOut;
        slot.dome.setLocalScale(domeScale, domeScale * 0.72, domeScale);
        slot.dome.setLocalEulerAngles(0, slot.age * 140, 0);
        slot.domeMat.opacity = Math.max(0, 0.88 * Math.pow(1 - t, 1.25));
        slot.domeMat.update();
      }

      // Staggered 3-puff curling dark soot smoke mushroom column
      if (!slot.isElectric) {
        const sA = 0.9 + slot.maxScale * 1.05 * easeOut;
        const sB = 0.7 + slot.maxScale * 0.92 * easeOut;
        const sC = 0.65 + slot.maxScale * 0.88 * easeOut;
        slot.smokeA.setLocalPosition(0, t * 3.8, 0);
        slot.smokeA.setLocalScale(sA, sA * 0.76, sA);
        slot.smokeB.setLocalPosition(t * 2.1, 0.5 + t * 2.6, t * 1.2);
        slot.smokeB.setLocalScale(sB, sB * 0.72, sB);
        slot.smokeC.setLocalPosition(-t * 1.8, 0.8 + t * 3.2, -t * 1.4);
        slot.smokeC.setLocalScale(sC, sC * 0.78, sC);
        slot.smokeMat.opacity = Math.max(0, 0.74 * (1 - t * 0.95));
        slot.smokeMat.update();
      }

      // Dynamic blast point light painting surrounding walls, bunkers & cars
      slot.light.intensity = Math.max(0, slot.baseLightIntensity * Math.pow(1 - t, 2.2));

      // Tumbling ballistic fiery shrapnel debris chunks with gravity & bounce
      for (let d = 0; d < slot.debris.length; d++) {
        const piece = slot.debris[d]!;
        if (!piece.entity.enabled) continue;
        piece.vy -= 22.0 * dt;
        const pos = piece.entity.getLocalPosition();
        let nextY = pos.y + piece.vy * dt;
        if (nextY < -0.25 && piece.vy < 0) {
          nextY = -0.25;
          piece.vy = -piece.vy * 0.34;
          piece.vx *= 0.72;
          piece.vz *= 0.72;
        }
        piece.entity.setLocalPosition(pos.x + piece.vx * dt, nextY, pos.z + piece.vz * dt);
        piece.rx += piece.rotSpeedX * dt;
        piece.ry += piece.rotSpeedY * dt;
        piece.entity.setLocalEulerAngles(piece.rx, piece.ry, 0);
      }
    }
  }

  destroy(): void {
    for (const e of this.bolts) e.destroy();
    for (const e of this.rockets) e.destroy();
    for (const slot of this.muzzleFlashes) {
      slot.group.destroy();
      slot.starMat.destroy();
      slot.smokeMat.destroy();
    }
    for (const slot of this.impacts) {
      slot.group.destroy();
      slot.flashMat.destroy();
      slot.sparkMat.destroy();
      slot.dustMat.destroy();
    }
    for (const p of this.rocketTrails) p.entity.destroy();
    this.prevProjectiles.clear();
    for (const e of this.mines) e.destroy();
    for (const rig of this.pickupRigs) rig.root.destroy();
    for (const slot of this.pickupClaims) {
      slot.group.destroy();
      slot.ringMat.destroy();
      slot.pillarMat.destroy();
      slot.sparkMat.destroy();
    }
    for (const sc of this.scorchDecals) {
      sc.entity.destroy();
      sc.mat.destroy();
    }
    for (const slot of this.explosions) {
      slot.group.destroy();
      slot.flashMat.destroy();
      slot.coreMat.destroy();
      slot.ringMat.destroy();
      slot.dustRingMat.destroy();
      slot.domeMat.destroy();
      slot.smokeMat.destroy();
      slot.debrisMat.destroy();
    }
    for (const m of this.sharedMaterials) m.destroy();
    for (const mesh of this.ownedMeshes) mesh.destroy();
    for (const tex of this.ownedTextures) tex.destroy();
  }
}
