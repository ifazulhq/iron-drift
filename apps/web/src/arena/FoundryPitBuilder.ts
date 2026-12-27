import * as pc from "playcanvas";
import {
  COLOR_PALETTE,
  FOUNDRY_PIT_LAYOUT,
  getArenaConfig,
  type ArenaId,
  type DynamicArenaSnapshot,
  type FurnaceStatus
} from "@iron-drift/shared";
import type { AssetLoader } from "../assets/AssetLoader";
import { InstancedArenaArchitecture, type InstancingStats } from "./InstancedArchitecture";
import { attachWorldPbrShader } from "../rendering/WorldPbrShaders";
import {
  HERO_ARENA_LIGHTING,
  applyLightingProfile,
  type SceneLightingProfile
} from "../rendering/HeroLighting";
import { makeSoftBeamConeTexture } from "../rendering/VolumetricAtmosphere";
import { ArenaSubsurfaceBanners } from "../rendering/SpecialtyShaders";
import { ProceduralSkyDome } from "../rendering/SkyDome";
import { RealisticSkylineBuilder } from "./RealisticSkylines";
import {
  makeArmoredContainerSet,
  makeHazardBandSet,
  makeLinearBaseAoTexture,
  makeRivetedSteelBeamSet
} from "./ArenaTextures";

const RAD_TO_DEG = 180 / Math.PI;

export interface FoundryArenaStats {
  readonly entityCount: number;
  readonly materialCount: number;
  readonly staticObstacles: number;
  readonly spawnPoints: number;
  readonly pickupLocations: number;
}

interface SteamPuff {
  entity: pc.Entity;
  originX: number;
  originY: number;
  originZ: number;
  phase: number;
  speed: number;
  driftSign: number;
}

interface FireBillboard {
  entity: pc.Entity;
  phase: number;
  speed: number;
  offsetX: number;
  offsetZ: number;
  baseWidth: number;
  baseHeight: number;
  swayPhase: number;
}

interface EmberSpark {
  entity: pc.Entity;
  phase: number;
  speed: number;
  radius: number;
  angle: number;
  spinSpeed: number;
}

interface FurnaceSmoke {
  entity: pc.Entity;
  phase: number;
  speed: number;
  offsetX: number;
  offsetZ: number;
}

/**
 * Generates a realistic multi-tongue licking flame texture (bright white-gold core,
 * turbulent orange body, curling ragged crimson tips fading cleanly to alpha 0).
 */
function makeFlameTongueTexture(
  device: pc.GraphicsDevice,
  palette: "fire" | "cryo" | "plasma"
): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 256);

    const drawTongue = (
      cx: number,
      baseW: number,
      topY: number,
      bend: number,
      innerColor: string,
      midColor: string,
      tipColor: string
    ): void => {
      const grad = ctx.createLinearGradient(cx, 248, cx + bend, topY);
      grad.addColorStop(0.0, "rgba(255,255,255,0)");
      grad.addColorStop(0.14, innerColor);
      grad.addColorStop(0.52, midColor);
      grad.addColorStop(0.84, tipColor);
      grad.addColorStop(1.0, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(cx - baseW * 0.65, 248);
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const y = 248 - t * (248 - topY);
        const w = baseW * Math.pow(1 - t, 0.78) * (1 + Math.sin(t * 14 + cx) * 0.14);
        const sway = Math.sin(t * 5.2) * bend * t;
        ctx.lineTo(cx - w + sway, y);
      }
      ctx.lineTo(cx + bend * 0.85, topY);
      for (let i = 20; i >= 0; i--) {
        const t = i / 20;
        const y = 248 - t * (248 - topY);
        const w = baseW * Math.pow(1 - t, 0.78) * (1 + Math.cos(t * 13 + cx) * 0.16);
        const sway = Math.sin(t * 5.2) * bend * t;
        ctx.lineTo(cx + w + sway, y);
      }
      ctx.closePath();
      ctx.fill();
    };

    if (palette === "cryo") {
      drawTongue(64, 46, 18, 12, "rgba(235,252,255,0.92)", "rgba(90,210,255,0.72)", "rgba(20,90,200,0.28)");
      drawTongue(40, 28, 52, -16, "rgba(220,248,255,0.85)", "rgba(75,195,255,0.62)", "rgba(18,80,190,0.22)");
      drawTongue(88, 28, 44, 18, "rgba(220,248,255,0.85)", "rgba(75,195,255,0.62)", "rgba(18,80,190,0.22)");
    } else if (palette === "plasma") {
      drawTongue(64, 46, 16, -12, "rgba(255,220,255,0.92)", "rgba(185,70,255,0.76)", "rgba(70,12,160,0.28)");
      drawTongue(42, 28, 48, -18, "rgba(220,245,255,0.84)", "rgba(80,185,255,0.65)", "rgba(90,20,170,0.24)");
      drawTongue(86, 28, 42, 16, "rgba(255,210,255,0.84)", "rgba(210,60,255,0.65)", "rgba(85,15,150,0.24)");
    } else {
      // Real turbulent fire: outer deep crimson-orange envelope + mid golden blaze + white-hot core
      drawTongue(64, 52, 10, 14, "rgba(255,210,80,0.95)", "rgba(255,95,12,0.82)", "rgba(165,20,4,0.26)");
      drawTongue(38, 30, 56, -18, "rgba(255,195,65,0.88)", "rgba(255,80,10,0.7)", "rgba(145,16,2,0.22)");
      drawTongue(90, 30, 46, 20, "rgba(255,195,65,0.88)", "rgba(255,80,10,0.7)", "rgba(145,16,2,0.22)");
      drawTongue(64, 24, 96, 5, "rgba(255,255,235,1)", "rgba(255,235,130,0.9)", "rgba(255,140,24,0.2)");
    }
  }

  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Generates a realistic cracked dark basalt / molten magma vein plate texture
 * for the recessed central furnace pit core.
 */
function makeMoltenMagmaTexture(device: pc.GraphicsDevice, isCryo: boolean): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = isCryo ? "#183344" : "#1B110D";
    ctx.fillRect(0, 0, 256, 256);

    // Molten glowing vein fissures
    ctx.lineCap = "round";
    for (let i = 0; i < 36; i++) {
      const x0 = ((i * 73) % 256);
      const y0 = ((i * 139) % 256);
      const ang = ((i * 47) % 360) * (Math.PI / 180);
      const len = 32 + (i % 5) * 18;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;

      ctx.strokeStyle = isCryo ? "rgba(95,215,255,0.65)" : "rgba(255,88,12,0.72)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      ctx.strokeStyle = isCryo ? "rgba(225,250,255,0.92)" : "rgba(255,220,110,0.92)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // Dark cooled slag crust patches for sharp real-world heat contrast
    for (let i = 0; i < 28; i++) {
      const cx = (i * 97 + 19) % 256;
      const cy = (i * 61 + 43) % 256;
      const r = 10 + (i % 4) * 7;
      ctx.fillStyle = isCryo ? "rgba(18,38,54,0.88)" : "rgba(22,16,14,0.92)";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_REPEAT;
  tex.addressV = pc.ADDRESS_REPEAT;
  return tex;
}

interface TexBinding {
  cat: "arena" | "garage";
  name: string;
  rx: number;
  ry: number;
  bump: number;
  tintHex: string;
  metalness: number;
  gloss: number;
}

interface BiomeSpec {
  readonly hdriId: string;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly skyboxMip: number;
  readonly ambientRgb: readonly [number, number, number];
  readonly fogRgb: readonly [number, number, number];
  readonly fogDensity: number;
  readonly sunRgb: readonly [number, number, number];
  readonly sunIntensity: number;
  readonly sunAngles: readonly [number, number];
  readonly rimRgb: readonly [number, number, number];
  readonly rimIntensity: number;
  readonly floor: TexBinding;
  readonly track: TexBinding;
  readonly wall: TexBinding;
  readonly bunker: TexBinding;
  readonly deck: TexBinding;
  readonly ramp: TexBinding;
  readonly grate: TexBinding;
  readonly showCranes: boolean;
  readonly skylineKind: "industrial" | "city" | "mesa" | "peaks";
  readonly signSubtitle: string;
}

const BIOMES: Readonly<Record<ArenaId, BiomeSpec>> = {
  foundry_pit: {
    hdriId: "hdri-foundry-sunset",
    envIntensity: 1.05,
    exposure: 1.18,
    skyboxMip: 0,
    ambientRgb: [0.3, 0.28, 0.28],
    fogRgb: [0.36, 0.29, 0.26],
    fogDensity: 0.0014,
    sunRgb: [1.0, 0.86, 0.68],
    sunIntensity: 3.15,
    sunAngles: [42, 38],
    rimRgb: [0.58, 0.72, 0.92],
    rimIntensity: 0.75,
    floor: { cat: "arena", name: "asphalt_pit_lane", rx: 14, ry: 14, bump: 0.72, tintHex: "#FFFFFF", metalness: 0.06, gloss: 0.88 },
    track: { cat: "garage", name: "brushed_concrete", rx: 2, ry: 16, bump: 0.5, tintHex: "#D2CFCB", metalness: 0.04, gloss: 0.85 },
    wall: { cat: "garage", name: "corrugated_iron", rx: 12, ry: 2, bump: 0.95, tintHex: "#D8D6D2", metalness: 0.55, gloss: 0.82 },
    bunker: { cat: "arena", name: "concrete_wall_005", rx: 3, ry: 1.4, bump: 0.95, tintHex: "#E2DED9", metalness: 0.04, gloss: 0.92 },
    deck: { cat: "garage", name: "metal_plate_02", rx: 6, ry: 6, bump: 0.65, tintHex: "#CDD2D6", metalness: 0.72, gloss: 0.88 },
    ramp: { cat: "arena", name: "rusty_metal_02", rx: 2.5, ry: 3, bump: 0.75, tintHex: "#D8D2CB", metalness: 0.65, gloss: 0.85 },
    grate: { cat: "arena", name: "metal_grate_rusty", rx: 4, ry: 4, bump: 0.95, tintHex: "#FFFFFF", metalness: 0.72, gloss: 0.85 },
    showCranes: true,
    skylineKind: "industrial",
    signSubtitle: "STEEL FOUNDRY  ·  CAUTION: MOLTEN CORE"
  },
  neon_district: {
    hdriId: "hdri-neon-city",
    envIntensity: 1.3,
    exposure: 1.24,
    skyboxMip: 0,
    ambientRgb: [0.18, 0.21, 0.3],
    fogRgb: [0.06, 0.08, 0.14],
    fogDensity: 0.0018,
    sunRgb: [0.76, 0.88, 1.0],
    sunIntensity: 2.25,
    sunAngles: [46, -32],
    rimRgb: [0.92, 0.38, 1.0],
    rimIntensity: 0.9,
    // Wet dark rain-slick charcoal tarmac reflecting cyan/magenta skyline cleanly
    floor: { cat: "arena", name: "asphalt_pit_lane", rx: 14, ry: 14, bump: 0.65, tintHex: "#383F4C", metalness: 0.18, gloss: 0.62 },
    track: { cat: "arena", name: "concrete_wall_005", rx: 2, ry: 14, bump: 0.45, tintHex: "#444C5C", metalness: 0.14, gloss: 0.62 },
    wall: { cat: "arena", name: "concrete_wall_005", rx: 8, ry: 1.6, bump: 0.85, tintHex: "#626B7C", metalness: 0.12, gloss: 0.78 },
    bunker: { cat: "arena", name: "concrete_wall_005", rx: 3, ry: 1.3, bump: 0.9, tintHex: "#6D7688", metalness: 0.15, gloss: 0.76 },
    deck: { cat: "garage", name: "metal_plate_02", rx: 6, ry: 6, bump: 0.55, tintHex: "#9AA8BA", metalness: 0.8, gloss: 0.65 },
    ramp: { cat: "garage", name: "metal_plate_02", rx: 2.5, ry: 3, bump: 0.5, tintHex: "#8E9CAE", metalness: 0.75, gloss: 0.68 },
    grate: { cat: "arena", name: "metal_grate_rusty", rx: 4, ry: 4, bump: 0.9, tintHex: "#A8C0D8", metalness: 0.78, gloss: 0.65 },
    showCranes: false,
    skylineKind: "city",
    signSubtitle: "NIGHT MEGABLOCK  ·  GRID OVERLOAD ACTIVE"
  },
  dust_devil: {
    hdriId: "hdri-desert-road",
    envIntensity: 1.15,
    exposure: 1.05,
    skyboxMip: 0,
    ambientRgb: [0.42, 0.36, 0.3],
    fogRgb: [0.66, 0.58, 0.48],
    fogDensity: 0.0011,
    sunRgb: [1.0, 0.95, 0.84],
    sunIntensity: 3.6,
    sunAngles: [52, 28],
    rimRgb: [0.68, 0.82, 1.0],
    rimIntensity: 0.7,
    // Real sun-baked red desert sand + worn canyon road tracks + sandstone cliffs
    floor: { cat: "arena", name: "red_sand", rx: 18, ry: 18, bump: 0.85, tintHex: "#FFFFFF", metalness: 0.0, gloss: 0.96 },
    track: { cat: "arena", name: "asphalt_pit_lane", rx: 2, ry: 14, bump: 0.65, tintHex: "#D9CFC3", metalness: 0.04, gloss: 0.9 },
    wall: { cat: "arena", name: "red_sandstone_wall", rx: 9, ry: 1.6, bump: 1.0, tintHex: "#FFFFFF", metalness: 0.0, gloss: 0.95 },
    bunker: { cat: "arena", name: "red_sandstone_wall", rx: 2.5, ry: 1.2, bump: 1.0, tintHex: "#F2E6DA", metalness: 0.0, gloss: 0.95 },
    deck: { cat: "arena", name: "rusty_metal_02", rx: 5, ry: 5, bump: 0.75, tintHex: "#E8DDD0", metalness: 0.58, gloss: 0.88 },
    ramp: { cat: "arena", name: "rusty_metal_02", rx: 2.5, ry: 3, bump: 0.75, tintHex: "#E8DDD0", metalness: 0.55, gloss: 0.88 },
    grate: { cat: "arena", name: "metal_grate_rusty", rx: 4, ry: 4, bump: 0.95, tintHex: "#FFFFFF", metalness: 0.68, gloss: 0.85 },
    showCranes: false,
    skylineKind: "mesa",
    signSubtitle: "RED CANYON QUARRY  ·  SANDSTORM VORTEX"
  },
  frostbite: {
    hdriId: "hdri-arctic-snow",
    envIntensity: 1.12,
    exposure: 0.98,
    skyboxMip: 0,
    ambientRgb: [0.42, 0.48, 0.56],
    fogRgb: [0.74, 0.82, 0.9],
    fogDensity: 0.0015,
    sunRgb: [0.96, 0.98, 1.0],
    sunIntensity: 2.95,
    sunAngles: [36, 44],
    rimRgb: [0.68, 0.84, 1.0],
    rimIntensity: 0.95,
    // Snow-packed icy tarmac + sparkling snowdrifts + frosted concrete
    floor: { cat: "arena", name: "asphalt_snow", rx: 14, ry: 14, bump: 0.75, tintHex: "#FFFFFF", metalness: 0.08, gloss: 0.78 },
    track: { cat: "arena", name: "snow_02", rx: 2, ry: 12, bump: 0.7, tintHex: "#FFFFFF", metalness: 0.02, gloss: 0.86 },
    wall: { cat: "arena", name: "concrete_wall_005", rx: 8, ry: 1.5, bump: 0.85, tintHex: "#DCE6EE", metalness: 0.08, gloss: 0.86 },
    bunker: { cat: "arena", name: "snow_02", rx: 2.5, ry: 1.3, bump: 0.8, tintHex: "#EEF4FA", metalness: 0.04, gloss: 0.85 },
    deck: { cat: "garage", name: "metal_plate_02", rx: 6, ry: 6, bump: 0.55, tintHex: "#C8DCEB", metalness: 0.65, gloss: 0.72 },
    ramp: { cat: "arena", name: "asphalt_snow", rx: 2.5, ry: 3, bump: 0.65, tintHex: "#E8F2FA", metalness: 0.1, gloss: 0.76 },
    grate: { cat: "arena", name: "metal_grate_rusty", rx: 4, ry: 4, bump: 0.85, tintHex: "#BFD4E2", metalness: 0.7, gloss: 0.72 },
    showCranes: true,
    skylineKind: "peaks",
    signSubtitle: "ARCTIC OUTPOST 04  ·  CRYO WHITEOUT"
  }
};

export function getArenaHdriAssetId(arenaId: ArenaId): string {
  return BIOMES[arenaId].hdriId;
}

export function getArenaAtmosphereSettings(arenaId: ArenaId): {
  exposure: number;
  envIntensity: number;
  skyboxMip: number;
} {
  const b = BIOMES[arenaId];
  return { exposure: b.exposure, envIntensity: b.envIntensity, skyboxMip: b.skyboxMip };
}

function createMat(
  diffuseHex: string,
  metalness: number,
  gloss: number,
  emissiveHex?: string,
  emissiveIntensity = 0
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(diffuseHex);
  mat.metalness = metalness;
  mat.gloss = gloss;
  mat.useMetalness = true;
  if (emissiveHex) {
    mat.emissive = new pc.Color().fromString(emissiveHex);
    mat.emissiveIntensity = emissiveIntensity;
  }
  mat.update();
  return mat;
}

function makeSoftCloudTexture(
  device: pc.GraphicsDevice,
  innerRgba: string,
  midRgba: string
): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.42, midRgba);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

function makeArenaSignTexture(
  device: pc.GraphicsDevice,
  title: string,
  subtitle: string,
  accentHex: string
): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#121519";
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillRect(0, 242, 1024, 14);
    ctx.fillStyle = "#F2F2EF";
    ctx.font = "800 92px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 512, 114);
    ctx.fillStyle = "#B4BBC2";
    ctx.font = "700 30px 'Inter', system-ui, sans-serif";
    ctx.fillText(subtitle, 512, 188);
  }
  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Builds all 4 battle arenas strictly from FOUNDRY_PIT_LAYOUT so collision,
 * ramps, spawns, and pickup positions stay 1:1 while each arena renders as a
 * genuinely distinct real-world photorealistic biome with CC0 Poly Haven PBR
 * textures, real CC0 photogrammetry .gltf props (barriers, drums, boulders,
 * floodlights), crisp 4-cascade shadows, and matched real-world HDRI skies.
 */
export class FoundryPitBuilder {
  readonly root: pc.Entity;
  readonly primaryKeyLight: pc.LightComponent;
  private rimKeyLight: pc.LightComponent | null = null;
  private heroLightingEnabled = false;
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly meshes: pc.Mesh[] = [];
  private readonly ownedTextures: pc.Texture[] = [];
  private readonly furnaceCoreMat: pc.StandardMaterial;
  private readonly furnacePlumeGroup: pc.Entity;
  private readonly furnaceLight: pc.LightComponent;
  private readonly beaconMat: pc.StandardMaterial;
  private readonly boostMat: pc.StandardMaterial;
  private readonly fireMatRef: pc.StandardMaterial;
  private readonly sparkMatRef: pc.StandardMaterial;
  private bloomEmissiveEnabled = true;
  private readonly pickupRings: pc.Entity[] = [];
  private readonly boostChevrons: pc.Entity[] = [];
  private readonly movingBarrierMeshes: pc.Entity[] = [];
  private readonly hazardZoneMesh: pc.Entity;
  private readonly coreControlRing: pc.Entity;
  private readonly steamPuffs: SteamPuff[] = [];
  private readonly fireBillboards: FireBillboard[] = [];
  private readonly emberSparks: EmberSpark[] = [];
  private readonly furnaceSmoke: FurnaceSmoke[] = [];
  private readonly overheadProps: pc.Entity[] = [];
  private readonly instancedArch: InstancedArenaArchitecture;
  private readonly sssBanners: ArenaSubsurfaceBanners;
  private readonly skyDome: ProceduralSkyDome;
  private readonly realisticSkyline: RealisticSkylineBuilder;
  private readonly heatShimmerRings: pc.Entity[] = [];
  private readonly heatShimmerMat: pc.StandardMaterial;
  private specialtyEnabled = true;
  private readonly aoDecalGroup: pc.Entity;
  private readonly aoDecalMat: pc.StandardMaterial;
  private readonly floodBeamGroup: pc.Entity;
  private readonly worldPbrSetters: Array<(enabled: boolean) => void> = [];
  private animTime = 0;
  private entityCount = 0;
  private destroyed = false;
  private readonly arenaId: ArenaId;
  private readonly biome: BiomeSpec;

  constructor(
    private readonly app: pc.Application,
    arenaId: ArenaId = "foundry_pit",
    private readonly assetLoader?: AssetLoader
  ) {
    this.arenaId = arenaId;
    this.biome = BIOMES[arenaId];
    const arenaCfg = getArenaConfig(arenaId);
    const pal = arenaCfg.palette;

    this.root = new pc.Entity("foundry-pit-root");
    this.app.root.addChild(this.root);

    // Neutral base tints allow real CC0 photo textures to render at full photorealistic fidelity
    const floorMat = createMat(this.biome.floor.tintHex, this.biome.floor.metalness, 0.28);
    const trackMat = createMat(this.biome.track.tintHex, this.biome.track.metalness, 0.28);
    const wallMat = createMat(this.biome.wall.tintHex, this.biome.wall.metalness, 0.35);
    const bunkerMat = createMat(this.biome.bunker.tintHex, this.biome.bunker.metalness, 0.28);
    const deckMat = createMat(this.biome.deck.tintHex, this.biome.deck.metalness, 0.45);
    const rampMat = createMat(this.biome.ramp.tintHex, this.biome.ramp.metalness, 0.42);
    const grateMat = createMat(this.biome.grate.tintHex, this.biome.grate.metalness, 0.42);
    const ribMat = createMat(
      arenaId === "dust_devil" ? "#6B5645" : arenaId === "frostbite" ? "#6D7C88" : "#3E454D",
      arenaId === "dust_devil" ? 0.16 : 0.82,
      0.56
    );
    const hazardMat = createMat(
      pal.accentHex,
      0.28,
      0.54,
      pal.accentHex,
      arenaId === "neon_district" ? 2.4 : 0.22
    );
    const craneMat = createMat(
      arenaId === "frostbite" ? "#5A7385" : "#C47D22",
      0.66,
      0.54
    );
    const weaponPadMat = createMat(pal.accentHex, 0.35, 0.72, pal.accentHex, 2.35);
    const utilityPadMat = createMat(COLOR_PALETTE.secondary, 0.35, 0.75, COLOR_PALETTE.secondary, 2.65);
    const barrierMat = createMat(
      "#FFFFFF",
      0.62,
      0.52,
      pal.accentHex,
      0.08
    );

    // Apply rich procedural PBR diffuse + normal + gloss maps to all previously flat structural obstacles
    const ribHex =
      arenaId === "dust_devil" ? "#7C624C" : arenaId === "frostbite" ? "#758A9A" : "#444D58";
    const ribSet = makeRivetedSteelBeamSet(app.graphicsDevice, ribHex, 101);
    ribMat.diffuse.set(1, 1, 1);
    ribMat.diffuseMap = ribSet.diffuse;
    ribMat.diffuseMapTiling.set(1, 3);
    ribMat.normalMap = ribSet.normal;
    ribMat.normalMapTiling.set(1, 3);
    ribMat.bumpiness = 1.25;
    ribMat.glossMap = ribSet.gloss;
    ribMat.glossMapTiling.set(1, 3);
    ribMat.glossInvert = false;
    ribMat.gloss = 0.78;
    ribMat.update();

    const hazardSet = makeHazardBandSet(app.graphicsDevice, pal.accentHex, arenaId);
    hazardMat.diffuse.set(1, 1, 1);
    hazardMat.diffuseMap = hazardSet.diffuse;
    hazardMat.diffuseMapTiling.set(6, 1);
    hazardMat.normalMap = hazardSet.normal;
    hazardMat.normalMapTiling.set(6, 1);
    hazardMat.bumpiness = 1.1;
    hazardMat.glossMap = hazardSet.gloss;
    hazardMat.glossMapTiling.set(6, 1);
    hazardMat.glossInvert = false;
    hazardMat.gloss = 0.68;
    hazardMat.update();

    const craneHex = arenaId === "frostbite" ? "#688296" : "#C98520";
    const craneSet = makeRivetedSteelBeamSet(app.graphicsDevice, craneHex, 211);
    craneMat.diffuse.set(1, 1, 1);
    craneMat.diffuseMap = craneSet.diffuse;
    craneMat.diffuseMapTiling.set(16, 1);
    craneMat.normalMap = craneSet.normal;
    craneMat.normalMapTiling.set(16, 1);
    craneMat.bumpiness = 1.3;
    craneMat.glossMap = craneSet.gloss;
    craneMat.glossMapTiling.set(8, 1);
    craneMat.glossInvert = false;
    craneMat.gloss = 0.74;
    craneMat.update();

    const barrierSet = makeArmoredContainerSet(app.graphicsDevice, arenaId);
    barrierMat.diffuseMap = barrierSet.diffuse;
    barrierMat.normalMap = barrierSet.normal;
    barrierMat.bumpiness = 1.5;
    barrierMat.glossMap = barrierSet.gloss;
    barrierMat.glossInvert = false;
    barrierMat.gloss = 0.76;
    barrierMat.update();

    this.ownedTextures.push(
      ribSet.diffuse,
      ribSet.normal,
      ribSet.gloss,
      hazardSet.diffuse,
      hazardSet.normal,
      hazardSet.gloss,
      craneSet.diffuse,
      craneSet.normal,
      craneSet.gloss,
      barrierSet.diffuse,
      barrierSet.normal,
      barrierSet.gloss
    );
    const skylineMat = createMat(
      arenaId === "dust_devil"
        ? "#9E6D4E"
        : arenaId === "frostbite"
          ? "#C8D8E6"
          : arenaId === "neon_district"
            ? "#1B2130"
            : "#2E3339",
      arenaId === "neon_district" ? 0.55 : 0.1,
      0.28
    );

    const zoneMat = createMat(pal.hazardHex, 0.1, 0.6, pal.hazardHex, 1.8);
    zoneMat.opacity = 0.24;
    zoneMat.blendType = pc.BLEND_NORMAL;
    zoneMat.depthWrite = false;
    zoneMat.update();

    const coreRingMat = createMat(COLOR_PALETTE.secondary, 0.1, 0.8, COLOR_PALETTE.secondary, 2.2);
    coreRingMat.opacity = 0.32;
    coreRingMat.blendType = pc.BLEND_NORMAL;
    coreRingMat.depthWrite = false;
    coreRingMat.update();

    const steamColorInner =
      arenaId === "dust_devil"
        ? "rgba(218,186,142,0.42)"
        : arenaId === "frostbite"
          ? "rgba(225,240,255,0.46)"
          : "rgba(218,224,230,0.36)";
    const steamColorMid =
      arenaId === "dust_devil"
        ? "rgba(190,152,108,0.18)"
        : arenaId === "frostbite"
          ? "rgba(198,222,245,0.2)"
          : "rgba(180,188,196,0.14)";
    const steamTex = makeSoftCloudTexture(app.graphicsDevice, steamColorInner, steamColorMid);
    const firePalette =
      arenaId === "frostbite" ? "cryo" : arenaId === "neon_district" ? "plasma" : "fire";
    const flameTex = makeFlameTongueTexture(app.graphicsDevice, firePalette);
    const sparkTex = makeSoftCloudTexture(
      app.graphicsDevice,
      arenaId === "frostbite" ? "rgba(220,250,255,1)" : "rgba(255,245,190,1)",
      arenaId === "frostbite" ? "rgba(80,200,255,0.5)" : "rgba(255,120,20,0.55)"
    );
    const darkSmokeTex = makeSoftCloudTexture(
      app.graphicsDevice,
      "rgba(28,26,26,0.58)",
      "rgba(18,16,18,0.24)"
    );
    const magmaTex = makeMoltenMagmaTexture(app.graphicsDevice, arenaId === "frostbite");
    this.ownedTextures.push(steamTex, flameTex, sparkTex, darkSmokeTex, magmaTex);

    const steamMat = new pc.StandardMaterial();
    steamMat.diffuse = new pc.Color(0.9, 0.9, 0.94);
    steamMat.emissive = new pc.Color(0.24, 0.25, 0.28);
    steamMat.opacityMap = steamTex;
    steamMat.opacityMapChannel = "a";
    steamMat.opacity = 0.52;
    steamMat.blendType = pc.BLEND_NORMAL;
    steamMat.depthWrite = false;
    steamMat.cull = pc.CULLFACE_NONE;
    steamMat.update();

    const fireMat = new pc.StandardMaterial();
    fireMat.diffuse = new pc.Color(0, 0, 0);
    fireMat.emissive =
      firePalette === "cryo"
        ? new pc.Color(0.35, 0.85, 1.0)
        : firePalette === "plasma"
          ? new pc.Color(0.92, 0.35, 1.0)
          : new pc.Color(1.0, 0.44, 0.14);
    fireMat.emissiveMap = flameTex;
    fireMat.emissiveIntensity = 0.88;
    fireMat.opacityMap = flameTex;
    fireMat.opacityMapChannel = "a";
    fireMat.opacity = 0.72;
    fireMat.blendType = pc.BLEND_ADDITIVEALPHA;
    fireMat.depthWrite = false;
    fireMat.cull = pc.CULLFACE_NONE;
    fireMat.update();

    const sparkMat = new pc.StandardMaterial();
    sparkMat.diffuse = new pc.Color(0, 0, 0);
    sparkMat.emissive = new pc.Color(1, 0.85, 0.45);
    sparkMat.emissiveMap = sparkTex;
    sparkMat.emissiveIntensity = 4.2;
    sparkMat.opacityMap = sparkTex;
    sparkMat.opacityMapChannel = "a";
    sparkMat.blendType = pc.BLEND_ADDITIVEALPHA;
    sparkMat.depthWrite = false;
    sparkMat.cull = pc.CULLFACE_NONE;
    sparkMat.update();

    const furnaceSmokeMat = new pc.StandardMaterial();
    furnaceSmokeMat.diffuse = new pc.Color(0.14, 0.13, 0.13);
    furnaceSmokeMat.opacityMap = darkSmokeTex;
    furnaceSmokeMat.opacityMapChannel = "a";
    furnaceSmokeMat.opacity = 0.62;
    furnaceSmokeMat.blendType = pc.BLEND_NORMAL;
    furnaceSmokeMat.depthWrite = false;
    furnaceSmokeMat.cull = pc.CULLFACE_NONE;
    furnaceSmokeMat.update();

    const signTex = makeArenaSignTexture(
      app.graphicsDevice,
      arenaCfg.name,
      this.biome.signSubtitle,
      pal.accentHex
    );
    this.ownedTextures.push(signTex);
    const signMat = new pc.StandardMaterial();
    signMat.diffuseMap = signTex;
    signMat.emissiveMap = signTex;
    signMat.emissiveIntensity = arenaId === "neon_district" ? 1.55 : 0.92;
    signMat.metalness = 0.35;
    signMat.gloss = 0.56;
    signMat.useMetalness = true;
    signMat.update();

    this.furnaceCoreMat = new pc.StandardMaterial();
    this.furnaceCoreMat.diffuseMap = magmaTex;
    this.furnaceCoreMat.emissiveMap = magmaTex;
    this.furnaceCoreMat.emissive = new pc.Color(1, 1, 1);
    this.furnaceCoreMat.emissiveIntensity = 1.65;
    this.furnaceCoreMat.diffuseMapTiling.set(2, 2);
    this.furnaceCoreMat.emissiveMapTiling.set(2, 2);
    this.furnaceCoreMat.metalness = 0.14;
    this.furnaceCoreMat.gloss = 0.36;
    this.furnaceCoreMat.useMetalness = true;
    this.furnaceCoreMat.update();
    this.beaconMat = createMat("#4A341F", 0.25, 0.78, pal.accentHex, 1.85);
    this.boostMat = createMat(COLOR_PALETTE.secondary, 0.15, 0.82, COLOR_PALETTE.secondary, 3.15);
    this.fireMatRef = fireMat;
    this.sparkMatRef = sparkMat;

    this.materials.push(
      floorMat,
      trackMat,
      wallMat,
      bunkerMat,
      deckMat,
      rampMat,
      grateMat,
      ribMat,
      hazardMat,
      craneMat,
      weaponPadMat,
      utilityPadMat,
      barrierMat,
      skylineMat,
      zoneMat,
      coreRingMat,
      steamMat,
      fireMat,
      sparkMat,
      furnaceSmokeMat,
      signMat,
      this.furnaceCoreMat,
      this.beaconMat,
      this.boostMat
    );

    this.primaryKeyLight = this.setupLightingAndAtmosphere();
    this.buildFloor(floorMat, trackMat, hazardMat);
    this.buildPerimeterWalls(wallMat, ribMat, hazardMat, signMat);
    this.buildCentralPlatformAndRamps(deckMat, rampMat, ribMat, hazardMat);
    this.buildBunkers(bunkerMat, ribMat, hazardMat);
    this.buildBoostPads(ribMat);
    const { plumeGroup, light } = this.buildFurnaceHazard(
      ribMat,
      grateMat,
      fireMat,
      sparkMat,
      furnaceSmokeMat
    );
    this.furnacePlumeGroup = plumeGroup;
    this.furnaceLight = light;
    this.buildPickupPads(weaponPadMat, utilityPadMat);
    this.buildIndustrialProps(craneMat, ribMat, steamMat, skylineMat, hazardMat);

    // Phase 11.5 — Armored corrugated blast-shield containers (with child contact AO pads)
    const containerAoTex = makeSoftCloudTexture(app.graphicsDevice, "rgba(0,0,0,0.78)", "rgba(0,0,0,0.28)");
    this.ownedTextures.push(containerAoTex);
    const containerAoMat = new pc.StandardMaterial();
    containerAoMat.diffuse = new pc.Color(0, 0, 0);
    containerAoMat.opacityMap = containerAoTex;
    containerAoMat.opacityMapChannel = "a";
    containerAoMat.opacity = 0.78;
    containerAoMat.blendType = pc.BLEND_NORMAL;
    containerAoMat.depthWrite = false;
    containerAoMat.useLighting = false;
    containerAoMat.useFog = true;
    containerAoMat.update();
    this.materials.push(containerAoMat);

    for (let i = 0; i < 2; i++) {
      const barrier = this.addMesh(
        `dynamic-barrier-${i}`,
        "box",
        barrierMat,
        0,
        1.6,
        i === 0 ? -30.5 : 30.5,
        7.0,
        3.2,
        2.8
      );
      // Grounding AO shadow pad attached cleanly beneath each moving armored container
      this.addMesh(
        `dynamic-barrier-ao-${i}`,
        "plane",
        containerAoMat,
        0,
        -0.494,
        0,
        1.32,
        1,
        1.48,
        0,
        0,
        0,
        barrier,
        false,
        false
      );
      this.movingBarrierMeshes.push(barrier);
    }

    this.hazardZoneMesh = this.addMesh(
      "dynamic-hazard-zone",
      "cylinder",
      zoneMat,
      0,
      0.16,
      0,
      15,
      0.2,
      15,
      0,
      0,
      0,
      this.root,
      false,
      false
    );
    this.hazardZoneMesh.enabled = false;

    this.coreControlRing = this.addMesh(
      "core-control-ring",
      "cylinder",
      coreRingMat,
      0,
      2.62,
      0,
      24,
      0.15,
      24,
      0,
      0,
      0,
      this.root,
      false,
      false
    );
    this.coreControlRing.enabled = false;

    // LEVEL 1 — GPU-instanced biome & industrial architecture (3 depth layers)
    this.instancedArch = new InstancedArenaArchitecture(app, this.root, arenaId, true);

    // Real-world procedural HDR cloud sky dome (fixes black Frostbite sky + Foundry/Desert/Neon clouds)
    this.skyDome = new ProceduralSkyDome(app, this.root, arenaId);

    // Real-world 360° displaced alpine mountains, stratified desert mesas, glass skyscrapers & steel-mill halls
    this.realisticSkyline = new RealisticSkylineBuilder(app, this.root, arenaId);

    // LEVEL 8 — Backlit subsurface-translucent warning banners + furnace heat-shimmer rings
    this.sssBanners = new ArenaSubsurfaceBanners(app, this.root, arenaId, true);
    this.heatShimmerMat = new pc.StandardMaterial();
    this.heatShimmerMat.diffuse = new pc.Color(0, 0, 0);
    this.heatShimmerMat.emissive =
      arenaId === "frostbite"
        ? new pc.Color(0.45, 0.88, 1.0)
        : arenaId === "neon_district"
          ? new pc.Color(0.75, 0.3, 1.0)
          : new pc.Color(1.0, 0.45, 0.1);
    this.heatShimmerMat.emissiveIntensity = 1.6;
    this.heatShimmerMat.opacity = 0.28;
    this.heatShimmerMat.blendType = pc.BLEND_ADDITIVEALPHA;
    this.heatShimmerMat.depthWrite = false;
    this.heatShimmerMat.update();
    this.materials.push(this.heatShimmerMat);
    for (let r = 0; r < 3; r++) {
      const shRing = this.addExactTorus(
        `furnace-heat-ring-${r}`,
        this.heatShimmerMat,
        0,
        FOUNDRY_PIT_LAYOUT.furnaceCenterY + 0.5 + r * 0.9,
        0,
        FOUNDRY_PIT_LAYOUT.furnaceRadius * (0.95 + r * 0.08),
        0.06,
        44,
        8
      );
      shRing.enabled = false;
      this.heatShimmerRings.push(shRing);
    }

    // LEVEL 4 — Soft grounded contact-AO aprons beneath bunkers & supply dock pads
    const aoTex = makeSoftCloudTexture(app.graphicsDevice, "rgba(0,0,0,0.68)", "rgba(0,0,0,0.28)");
    this.ownedTextures.push(aoTex);
    this.aoDecalMat = new pc.StandardMaterial();
    this.aoDecalMat.diffuse = new pc.Color(0, 0, 0);
    this.aoDecalMat.opacityMap = aoTex;
    this.aoDecalMat.opacityMapChannel = "a";
    this.aoDecalMat.opacity = 0.65;
    this.aoDecalMat.blendType = pc.BLEND_NORMAL;
    this.aoDecalMat.depthWrite = false;
    this.aoDecalMat.useLighting = false;
    this.aoDecalMat.useFog = true;
    this.aoDecalMat.update();
    this.materials.push(this.aoDecalMat);

    this.aoDecalGroup = new pc.Entity("arena-ao-decals");
    this.root.addChild(this.aoDecalGroup);
    for (const p of FOUNDRY_PIT_LAYOUT.pickupLocations) {
      this.addMesh(
        `${p.id}-ao`,
        "plane",
        this.aoDecalMat,
        p.x,
        p.y + 0.018,
        p.z,
        4.6,
        1,
        4.6,
        0,
        0,
        0,
        this.aoDecalGroup,
        false,
        false
      );
    }
    for (const obs of FOUNDRY_PIT_LAYOUT.bunkerObstacles) {
      const cx = (obs.minX + obs.maxX) * 0.5;
      const cz = (obs.minZ + obs.maxZ) * 0.5;
      const sx = obs.maxX - obs.minX;
      const sz = obs.maxZ - obs.minZ;
      this.addMesh(
        `${obs.id}-ao`,
        "plane",
        this.aoDecalMat,
        cx,
        0.016,
        cz,
        sx + 5.2,
        1,
        sz + 5.2,
        0,
        0,
        0,
        this.aoDecalGroup,
        false,
        false
      );
    }

    // Linear baseboard contact-AO seams grounding all 8 perimeter walls & central platform walls
    const baseAoTex = makeLinearBaseAoTexture(app.graphicsDevice);
    this.ownedTextures.push(baseAoTex);
    const baseAoMat = new pc.StandardMaterial();
    baseAoMat.diffuse = new pc.Color(0, 0, 0);
    baseAoMat.opacityMap = baseAoTex;
    baseAoMat.opacityMapChannel = "a";
    baseAoMat.opacity = 0.72;
    baseAoMat.blendType = pc.BLEND_NORMAL;
    baseAoMat.depthWrite = false;
    baseAoMat.useLighting = false;
    baseAoMat.useFog = true;
    baseAoMat.update();
    this.materials.push(baseAoMat);

    for (const w of FOUNDRY_PIT_LAYOUT.walls) {
      // Position edge flush against inner wall face pointing inward; yawDeg aligns local -Z (dark AO seam) to (w.nx, w.nz)
      const stripDepth = 4.2;
      const px = w.centerX - w.nx * (stripDepth * 0.5);
      const pz = w.centerZ - w.nz * (stripDepth * 0.5);
      this.addMesh(
        `${w.id}-base-ao`,
        "plane",
        baseAoMat,
        px,
        0.019,
        pz,
        w.length + 3.0,
        1,
        stripDepth,
        0,
        w.yawDeg,
        0,
        this.aoDecalGroup,
        false,
        false
      );
    }

    // Central raised platform contact-AO skirts (grounding dark walls cleanly to asphalt)
    const pHalf = FOUNDRY_PIT_LAYOUT.platformHalfSize;
    this.addMesh(
      "platform-base-ao",
      "plane",
      this.aoDecalMat,
      0,
      0.015,
      0,
      pHalf * 2 + 8.5,
      1,
      pHalf * 2 + 8.5,
      0,
      0,
      0,
      this.aoDecalGroup,
      false,
      false
    );

    // LEVEL 2 — World-space multi-scale PBR noise breakup, rust-vs-metal gloss & micro-normals
    const dev = app.graphicsDevice;
    this.worldPbrSetters.push(
      attachWorldPbrShader(dev, floorMat, { kind: "floor", arenaId }, true),
      attachWorldPbrShader(dev, trackMat, { kind: "track", arenaId }, true),
      attachWorldPbrShader(dev, wallMat, { kind: "wall", arenaId }, true),
      attachWorldPbrShader(dev, bunkerMat, { kind: "bunker", arenaId }, true),
      attachWorldPbrShader(dev, deckMat, { kind: "metal", arenaId }, true),
      attachWorldPbrShader(dev, rampMat, { kind: "metal", arenaId }, true),
      attachWorldPbrShader(dev, grateMat, { kind: "metal", arenaId }, true),
      attachWorldPbrShader(dev, barrierMat, { kind: "metal", arenaId }, true)
    );

    // LEVEL 7 — Soft volumetric down-cones on all 4 central-platform tripod floodlights
    const beamTex = makeSoftBeamConeTexture(app.graphicsDevice);
    this.ownedTextures.push(beamTex);
    const floodBeamMat = new pc.StandardMaterial();
    floodBeamMat.diffuse = new pc.Color(0, 0, 0);
    floodBeamMat.emissive =
      arenaId === "neon_district"
        ? new pc.Color(0.55, 0.85, 1.0)
        : arenaId === "frostbite"
          ? new pc.Color(0.8, 0.94, 1.0)
          : new pc.Color(1.0, 0.88, 0.68);
    floodBeamMat.emissiveMap = beamTex;
    floodBeamMat.emissiveIntensity = 0.65;
    floodBeamMat.opacityMap = beamTex;
    floodBeamMat.opacityMapChannel = "a";
    floodBeamMat.opacity = 0.14;
    floodBeamMat.blendType = pc.BLEND_ADDITIVEALPHA;
    floodBeamMat.depthWrite = false;
    floodBeamMat.cull = pc.CULLFACE_NONE;
    floodBeamMat.useLighting = false;
    floodBeamMat.update();
    this.materials.push(floodBeamMat);

    this.floodBeamGroup = new pc.Entity("arena-flood-beams");
    this.floodBeamGroup.enabled = false;
    this.root.addChild(this.floodBeamGroup);
    for (const fl of FOUNDRY_PIT_LAYOUT.floodlights) {
      const beam = new pc.Entity(`${fl.id}-beam`);
      beam.addComponent("render", {
        type: "cone",
        material: floodBeamMat,
        castShadows: false,
        receiveShadows: false
      });
      const inwardX = fl.x > 0 ? -2.8 : 2.8;
      const inwardZ = fl.z > 0 ? -2.8 : 2.8;
      beam.setPosition(
        fl.x + inwardX,
        FOUNDRY_PIT_LAYOUT.platformHeight + 1.65,
        fl.z + inwardZ
      );
      beam.lookAt(0, FOUNDRY_PIT_LAYOUT.platformHeight, 0);
      beam.rotateLocal(90, 0, 0);
      beam.setLocalScale(4.6, 8.2, 4.6);
      this.floodBeamGroup.addChild(beam);
    }

    if (this.assetLoader) {
      void this.loadBiomeTextures(
        floorMat,
        trackMat,
        wallMat,
        bunkerMat,
        deckMat,
        rampMat,
        grateMat,
        barrierMat
      );
      void this.loadPhotogrammetryProps();
    }
  }

  get instancingStats(): InstancingStats {
    return this.instancedArch.stats;
  }

  setInstancingEnabled(enabled: boolean): void {
    this.instancedArch.setEnabled(enabled);
  }

  setAoEnabled(enabled: boolean): void {
    this.aoDecalGroup.enabled = enabled;
  }

  setBloomEmissiveEnabled(enabled: boolean): void {
    this.bloomEmissiveEnabled = enabled;
    this.instancedArch.setBloomEmissiveEnabled(enabled);
    this.fireMatRef.emissiveIntensity = enabled ? 3.4 : 0.88;
    this.fireMatRef.update();
    this.sparkMatRef.emissiveIntensity = enabled ? 10.5 : 4.2;
    this.sparkMatRef.update();
    this.boostMat.emissiveIntensity = enabled ? 3.2 : 1.5;
    this.boostMat.update();
  }

  setVolumetricEnabled(enabled: boolean): void {
    this.floodBeamGroup.enabled = enabled;
  }

  setSpecialtyShadersEnabled(enabled: boolean): void {
    this.specialtyEnabled = enabled;
    this.sssBanners.setEnabled(enabled);
    if (!enabled) {
      for (const r of this.heatShimmerRings) r.enabled = false;
    }
  }

  setWorldPbrEnabled(enabled: boolean): void {
    for (const setter of this.worldPbrSetters) setter(enabled);
  }

  getActiveLightingProfile(): SceneLightingProfile {
    if (this.heroLightingEnabled) {
      return HERO_ARENA_LIGHTING[this.arenaId];
    }
    const b = this.biome;
    return {
      ambientRgb: b.ambientRgb,
      fogRgb: b.fogRgb,
      fogDensity: b.fogDensity,
      sunRgb: b.sunRgb,
      sunIntensity: b.sunIntensity,
      sunAngles: b.sunAngles,
      rimRgb: b.rimRgb,
      rimIntensity: b.rimIntensity,
      rimAngles: [26, -146],
      envIntensity: b.envIntensity,
      exposure: b.exposure,
      cascadeDistribution: 0.62,
      shadowBias: 0.012,
      normalOffsetBias: 0.045
    };
  }

  setHeroLightingEnabled(enabled: boolean): SceneLightingProfile {
    this.heroLightingEnabled = enabled;
    const profile = this.getActiveLightingProfile();
    applyLightingProfile(this.app.scene, this.primaryKeyLight, this.rimKeyLight, profile);
    return profile;
  }

  get stats(): FoundryArenaStats {
    return {
      entityCount: this.entityCount,
      materialCount: this.materials.length,
      staticObstacles:
        FOUNDRY_PIT_LAYOUT.bunkerObstacles.length +
        FOUNDRY_PIT_LAYOUT.platformRetainingWalls.length,
      spawnPoints: FOUNDRY_PIT_LAYOUT.spawnPoints.length,
      pickupLocations: FOUNDRY_PIT_LAYOUT.pickupLocations.length
    };
  }

  private async loadBiomeTextures(
    floorMat: pc.StandardMaterial,
    trackMat: pc.StandardMaterial,
    wallMat: pc.StandardMaterial,
    bunkerMat: pc.StandardMaterial,
    deckMat: pc.StandardMaterial,
    rampMat: pc.StandardMaterial,
    grateMat: pc.StandardMaterial,
    barrierMat: pc.StandardMaterial
  ): Promise<void> {
    if (!this.assetLoader) return;
    const bind = async (mat: pc.StandardMaterial, spec: TexBinding): Promise<void> => {
      try {
        const [d, n, r] = await Promise.all([
          this.assetLoader!.loadFromManifest(`tex-${spec.cat}-${spec.name}-diffuse`),
          this.assetLoader!.loadFromManifest(`tex-${spec.cat}-${spec.name}-nor_gl`),
          this.assetLoader!.loadFromManifest(`tex-${spec.cat}-${spec.name}-rough`)
        ]);
        if (this.destroyed) return;
        const maxAniso = this.app.graphicsDevice.maxAnisotropy ?? 4;
        const prep = (t: pc.Texture): void => {
          t.addressU = pc.ADDRESS_REPEAT;
          t.addressV = pc.ADDRESS_REPEAT;
          t.anisotropy = Math.min(8, Math.max(1, maxAniso));
        };
        const dt = d.resource as pc.Texture;
        const nt = n.resource as pc.Texture;
        const rt = r.resource as pc.Texture;
        if (dt) {
          prep(dt);
          mat.diffuseMap = dt;
          mat.diffuseMapTiling.set(spec.rx, spec.ry);
        }
        if (nt) {
          prep(nt);
          mat.normalMap = nt;
          mat.normalMapTiling.set(spec.rx, spec.ry);
          mat.bumpiness = spec.bump;
        }
        if (rt) {
          prep(rt);
          mat.glossMap = rt;
          mat.glossMapTiling.set(spec.rx, spec.ry);
          mat.glossInvert = true;
          mat.gloss = spec.gloss;
        }
        mat.diffuse.fromString(spec.tintHex);
        mat.metalness = spec.metalness;
        mat.update();
      } catch (err) {
        console.warn(`[FoundryPitBuilder] Texture set "${spec.name}" failed:`, err);
      }
    };

    await Promise.all([
      bind(floorMat, { ...this.biome.floor, bump: this.biome.floor.bump * 1.2 }),
      bind(trackMat, { ...this.biome.track, bump: this.biome.track.bump * 1.25 }),
      bind(wallMat, { ...this.biome.wall, bump: Math.min(1.45, this.biome.wall.bump * 1.32) }),
      bind(bunkerMat, { ...this.biome.bunker, bump: Math.min(1.45, this.biome.bunker.bump * 1.32) }),
      bind(deckMat, { ...this.biome.deck, bump: Math.min(1.35, this.biome.deck.bump * 1.35) }),
      bind(rampMat, { ...this.biome.ramp, bump: Math.min(1.35, this.biome.ramp.bump * 1.35) }),
      bind(grateMat, { ...this.biome.grate, bump: Math.min(1.35, this.biome.grate.bump * 1.28) })
    ]);
    // Keep procedural corrugated steel armor texture on moving barriers (do not overwrite with metal_grate_rusty!)
    void barrierMat;
  }

  /**
   * Loads real CC0 Poly Haven photogrammetry .gltf props and places them
   * strictly outside drivable vehicle lanes & collision envelopes so they add
   * dramatic real-world realism and crisp ground shadows with zero hitbox risk.
   */
  private async loadPhotogrammetryProps(): Promise<void> {
    if (!this.assetLoader) return;

    const place = (
      id: string,
      x: number,
      y: number,
      z: number,
      rotY: number,
      scale: number,
      name: string
    ): void => {
      const entity = this.assetLoader?.instantiateGlb(id, name);
      if (!entity) return;
      entity.setPosition(x, y, z);
      entity.setEulerAngles(0, rotY, 0);
      entity.setLocalScale(scale, scale, scale);
      const renders = entity.findComponents("render") as pc.RenderComponent[];
      for (const rc of renders) {
        rc.castShadows = true;
        rc.receiveShadows = true;
      }
      this.root.addChild(entity);
      this.entityCount++;
    };

    try {
      await Promise.all([
        this.assetLoader.loadFromManifest("prop-concrete-barrier"),
        this.assetLoader.loadFromManifest("prop-barrel"),
        this.assetLoader.loadFromManifest("prop-floodlight"),
        this.arenaId === "dust_devil" || this.arenaId === "frostbite"
          ? this.assetLoader.loadFromManifest("prop-boulder")
          : Promise.resolve(null)
      ]);
      if (this.destroyed) return;

      // Read exact shared coordinates from FOUNDRY_PIT_LAYOUT so visuals === server collision
      for (const b of FOUNDRY_PIT_LAYOUT.jerseyBarriers) {
        place("prop-concrete-barrier", b.x, 0.02, b.z, b.rotYDeg, b.scale, b.id);
      }

      for (const d of FOUNDRY_PIT_LAYOUT.drumProps) {
        place("prop-barrel", d.x, 0.02, d.z, d.rotYDeg, d.scale, d.id);
      }

      const pY = FOUNDRY_PIT_LAYOUT.platformHeight;
      for (const f of FOUNDRY_PIT_LAYOUT.floodlights) {
        const lift = 0.77 * f.scale;
        place("prop-floodlight", f.x, pY + lift, f.z, f.rotYDeg, f.scale, f.id);
      }

      // Real photogrammetry boulders (in-arena solid boulders read from shared layout + outer scenic ring)
      if (this.arenaId === "dust_devil" || this.arenaId === "frostbite") {
        for (const rock of FOUNDRY_PIT_LAYOUT.inArenaBoulders) {
          place("prop-boulder", rock.x, rock.scale * 0.04, rock.z, rock.rotYDeg, rock.scale, rock.id);
        }
        const outerRocks: ReadonlyArray<[number, number, number, number]> = [
          [-84, -34, 8.5, 40],
          [86, 30, 9.5, 195],
          [32, -88, 10.5, 85],
          [-34, 86, 9.0, 290]
        ];
        outerRocks.forEach(([x, z, sc, ry], i) => {
          place("prop-boulder", x, sc * 0.04, z, ry, sc, `boulder-outer-${i}`);
        });
      }
    } catch (err) {
      console.warn("[FoundryPitBuilder] Prop loading failed:", err);
    }
  }

  private addMesh(
    name: string,
    type: "box" | "plane" | "cylinder" | "cone" | "torus" | "sphere",
    material: pc.StandardMaterial,
    px: number,
    py: number,
    pz: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: pc.Entity = this.root,
    castShadows = true,
    receiveShadows = true
  ): pc.Entity {
    const e = new pc.Entity(name);
    e.addComponent("render", { type, material, castShadows, receiveShadows });
    e.setPosition(px, py, pz);
    e.setLocalScale(sx, sy, sz);
    if (rx !== 0 || ry !== 0 || rz !== 0) {
      e.setEulerAngles(rx, ry, rz);
    }
    parent.addChild(e);
    this.entityCount++;
    return e;
  }

  private addExactTorus(
    name: string,
    material: pc.StandardMaterial,
    px: number,
    py: number,
    pz: number,
    ringRadius: number,
    tubeRadius: number,
    segments: number,
    sides: number,
    scaleY = 1.0,
    parent: pc.Entity = this.root
  ): pc.Entity {
    const mesh = pc.createTorus(this.app.graphicsDevice, {
      ringRadius,
      tubeRadius,
      segments,
      sides
    });
    this.meshes.push(mesh);
    const e = new pc.Entity(name);
    e.addComponent("render", {
      meshInstances: [new pc.MeshInstance(mesh, material)],
      castShadows: false,
      receiveShadows: true
    });
    e.setPosition(px, py, pz);
    if (scaleY !== 1.0) e.setLocalScale(1, scaleY, 1);
    parent.addChild(e);
    this.entityCount++;
    return e;
  }

  private setupLightingAndAtmosphere(): pc.LightComponent {
    const b = this.biome;
    this.app.scene.ambientLight = new pc.Color(b.ambientRgb[0], b.ambientRgb[1], b.ambientRgb[2]);
    this.app.scene.fog.type = pc.FOG_EXP2;
    this.app.scene.fog.color.set(b.fogRgb[0], b.fogRgb[1], b.fogRgb[2]);
    this.app.scene.fog.density = b.fogDensity;

    const keyLight = new pc.Entity("foundry-key-light");
    keyLight.addComponent("light", {
      type: "directional",
      color: new pc.Color(b.sunRgb[0], b.sunRgb[1], b.sunRgb[2]),
      intensity: b.sunIntensity,
      castShadows: false
    });
    keyLight.setEulerAngles(b.sunAngles[0], b.sunAngles[1], 0);
    this.root.addChild(keyLight);

    const coolRim = new pc.Entity("foundry-rim-light");
    coolRim.addComponent("light", {
      type: "directional",
      color: new pc.Color(b.rimRgb[0], b.rimRgb[1], b.rimRgb[2]),
      intensity: b.rimIntensity,
      castShadows: false
    });
    coolRim.setEulerAngles(26, -146, 0);
    this.root.addChild(coolRim);
    this.rimKeyLight = coolRim.light ?? null;
    this.entityCount += 2;

    const keyComp = keyLight.light;
    if (!keyComp) {
      throw new Error("Failed to attach Foundry Pit key light");
    }
    return keyComp;
  }

  private buildFloor(
    floorMat: pc.StandardMaterial,
    trackMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial
  ): void {
    const size = FOUNDRY_PIT_LAYOUT.apothem * 2 + 24;
    this.addMesh("floor-main", "plane", floorMat, 0, 0, 0, size, 1, size, 0, 0, 0, this.root, false, true);

    // Subtle outer surrounding terrain skirt so no hard drop-off is visible past walls
    this.addMesh("floor-apron", "plane", floorMat, 0, -0.04, 0, 420, 1, 420, 0, 0, 0, this.root, false, true);

    // Flat painted track rings (exact torus dimensions — zero bloat)
    this.addExactTorus("lane-ring-inner", trackMat, 0, 0.015, 0, 32, 0.42, 72, 8, 0.06);
    this.addExactTorus("lane-ring-outer", hazardMat, 0, 0.018, 0, 52, 0.2, 80, 8, 0.08);

    // Cross-axis tracks leading to the 4 ramps
    this.addMesh("track-ns", "plane", trackMat, 0, 0.012, 0, 11.2, 1, 138, 0, 0, 0, this.root, false, true);
    this.addMesh("track-ew", "plane", trackMat, 0, 0.012, 0, 138, 1, 11.2, 0, 0, 0, this.root, false, true);
  }

  private buildPerimeterWalls(
    wallMat: pc.StandardMaterial,
    ribMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial,
    signMat: pc.StandardMaterial
  ): void {
    const thick = 3.2;

    for (const wall of FOUNDRY_PIT_LAYOUT.walls) {
      const cx = wall.centerX + wall.nx * (thick * 0.5);
      const cz = wall.centerZ + wall.nz * (thick * 0.5);

      this.addMesh(
        wall.id,
        "box",
        wallMat,
        cx,
        wall.height * 0.5,
        cz,
        wall.length + 2.4,
        wall.height,
        thick,
        0,
        wall.yawDeg,
        0
      );

      this.addMesh(
        `${wall.id}-band`,
        "box",
        hazardMat,
        wall.centerX + wall.nx * 0.08,
        1.1,
        wall.centerZ + wall.nz * 0.08,
        wall.length + 1.0,
        0.34,
        0.24,
        0,
        wall.yawDeg,
        0,
        this.root,
        true,
        true
      );

      this.addMesh(
        `${wall.id}-cap`,
        "box",
        ribMat,
        cx,
        wall.height + 0.35,
        cz,
        wall.length + 3.0,
        0.7,
        thick + 0.8,
        0,
        wall.yawDeg,
        0
      );

      // Buttress ribs on industrial / urban / arctic walls (clean cliff faces for Dust Devil)
      if (this.arenaId !== "dust_devil") {
        const tx = -wall.nz;
        const tz = wall.nx;
        for (let r = -2; r <= 2; r++) {
          const offset = r * 12.2;
          const bx = wall.centerX + wall.nx * 0.35 + tx * offset;
          const bz = wall.centerZ + wall.nz * 0.35 + tz * offset;
          this.addMesh(
            `${wall.id}-rib-${r}`,
            "box",
            ribMat,
            bx,
            wall.height * 0.5,
            bz,
            1.35,
            wall.height + 0.4,
            1.2,
            0,
            wall.yawDeg,
            0
          );
        }
      }

      if (wall.id === "wall-n" || wall.id === "wall-s") {
        this.addMesh(
          `${wall.id}-sign`,
          "box",
          signMat,
          wall.centerX - wall.nx * 0.25,
          5.3,
          wall.centerZ - wall.nz * 0.25,
          18,
          4.2,
          0.25,
          0,
          wall.yawDeg,
          0,
          this.root,
          false,
          true
        );
      }
    }
  }

  private buildCentralPlatformAndRamps(
    deckMat: pc.StandardMaterial,
    rampMat: pc.StandardMaterial,
    steelMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial
  ): void {
    const pHalf = FOUNDRY_PIT_LAYOUT.platformHalfSize;
    const pH = FOUNDRY_PIT_LAYOUT.platformHeight;
    const size = pHalf * 2;

    this.addMesh("central-platform", "box", deckMat, 0, pH * 0.5, 0, size, pH, size);

    for (const curb of FOUNDRY_PIT_LAYOUT.platformRetainingWalls) {
      const sx = curb.maxX - curb.minX;
      const sz = curb.maxZ - curb.minZ;
      const cx = (curb.minX + curb.maxX) * 0.5;
      const cz = (curb.minZ + curb.maxZ) * 0.5;
      this.addMesh(`${curb.id}-trim`, "box", hazardMat, cx, pH + 0.04, cz, sx, 0.08, sz, 0, 0, 0, this.root, false, true);
    }

    for (const r of FOUNDRY_PIT_LAYOUT.ramps) {
      const sx = r.maxX - r.minX;
      const sz = r.maxZ - r.minZ;
      const horizLen = r.axis === "north" || r.axis === "south" ? sz : sx;
      const width = r.axis === "north" || r.axis === "south" ? sx : sz;
      const slopeLen = Math.hypot(horizLen, pH);
      const pitchRad = Math.atan2(pH, horizLen);
      const pitchDeg = pitchRad * RAD_TO_DEG;

      const cx = (r.minX + r.maxX) * 0.5;
      const cz = (r.minZ + r.maxZ) * 0.5;

      // PlayCanvas right-handed Y-up Euler (YXZ order):
      // north/west/east orient local +Z toward the raised central platform (y=2.5),
      // so -pitchDeg lifts local +Z up; south orients local -Z toward platform, so +pitchDeg lifts -Z up.
      let rx = 0;
      let ry = 0;
      if (r.axis === "north") {
        rx = -pitchDeg;
      } else if (r.axis === "south") {
        rx = pitchDeg;
      } else if (r.axis === "west") {
        ry = 90;
        rx = -pitchDeg;
      } else {
        ry = -90;
        rx = -pitchDeg;
      }

      const thickness = 0.5;
      const centerY = pH * 0.5 - (thickness * 0.5) / Math.cos(pitchRad);
      this.addMesh(
        r.id,
        "box",
        rampMat,
        cx,
        centerY,
        cz,
        width,
        thickness,
        slopeLen,
        rx,
        ry,
        0
      );

      if (r.axis === "north" || r.axis === "south") {
        this.addMesh(`${r.id}-rail-l`, "box", steelMat, cx - width * 0.5, pH * 0.5 + 0.18, cz, 0.42, 0.7, slopeLen, rx, 0, 0);
        this.addMesh(`${r.id}-rail-r`, "box", steelMat, cx + width * 0.5, pH * 0.5 + 0.18, cz, 0.42, 0.7, slopeLen, rx, 0, 0);
      } else {
        this.addMesh(`${r.id}-rail-l`, "box", steelMat, cx, pH * 0.5 + 0.18, cz - width * 0.5, 0.42, 0.7, slopeLen, rx, ry, 0);
        this.addMesh(`${r.id}-rail-r`, "box", steelMat, cx, pH * 0.5 + 0.18, cz + width * 0.5, 0.42, 0.7, slopeLen, rx, ry, 0);
      }
    }

    const cornerPos: ReadonlyArray<[number, number]> = [
      [-pHalf + 1.2, -pHalf + 1.2],
      [pHalf - 1.2, -pHalf + 1.2],
      [-pHalf + 1.2, pHalf - 1.2],
      [pHalf - 1.2, pHalf - 1.2]
    ];
    for (let i = 0; i < cornerPos.length; i++) {
      const cp = cornerPos[i];
      if (!cp) continue;
      this.addMesh(`beacon-post-${i}`, "cylinder", steelMat, cp[0], pH + 1.9, cp[1], 0.36, 3.8, 0.36);
      this.addMesh(`beacon-bulb-${i}`, "sphere", this.beaconMat, cp[0], pH + 3.92, cp[1], 0.55, 0.55, 0.55, 0, 0, 0, this.root, false, false);
    }
  }

  private buildBunkers(
    bunkerMat: pc.StandardMaterial,
    ribMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial
  ): void {
    for (const obs of FOUNDRY_PIT_LAYOUT.bunkerObstacles) {
      const sx = obs.maxX - obs.minX;
      const sy = obs.maxY - obs.minY;
      const sz = obs.maxZ - obs.minZ;
      const cx = (obs.minX + obs.maxX) * 0.5;
      const cy = (obs.minY + obs.maxY) * 0.5;
      const cz = (obs.minZ + obs.maxZ) * 0.5;

      this.addMesh(obs.id, "box", bunkerMat, cx, cy, cz, sx, sy, sz);
      this.addMesh(`${obs.id}-cap`, "box", ribMat, cx, obs.maxY + 0.18, cz, sx + 0.36, 0.36, sz + 0.36);
      this.addMesh(`${obs.id}-base`, "box", ribMat, cx, 0.25, cz, sx + 0.26, 0.5, sz + 0.26);
      this.addMesh(`${obs.id}-stripe`, "box", hazardMat, cx, 1.15, cz, sx + 0.14, 0.3, sz + 0.14, 0, 0, 0, this.root, true, true);
    }
  }

  private buildBoostPads(ribMat: pc.StandardMaterial): void {
    for (const pad of FOUNDRY_PIT_LAYOUT.boostPads) {
      this.addMesh(
        `${pad.id}-frame`,
        "box",
        ribMat,
        pad.x,
        0.04,
        pad.z,
        pad.halfWidth * 2 + 0.5,
        0.08,
        pad.halfLength * 2 + 0.5,
        0,
        0,
        0,
        this.root,
        false,
        true
      );

      for (let i = -2; i <= 2; i++) {
        const strip = this.addMesh(
          `${pad.id}-strip-${i}`,
          "box",
          this.boostMat,
          pad.x,
          0.09,
          pad.z + i * 2.2,
          pad.halfWidth * 1.65,
          0.05,
          0.75,
          0,
          0,
          0,
          this.root,
          false,
          false
        );
        this.boostChevrons.push(strip);
      }
    }
  }

  private buildFurnaceHazard(
    ribMat: pc.StandardMaterial,
    grateMat: pc.StandardMaterial,
    fireMat: pc.StandardMaterial,
    sparkMat: pc.StandardMaterial,
    smokeMat: pc.StandardMaterial
  ): { plumeGroup: pc.Entity; light: pc.LightComponent } {
    const y = FOUNDRY_PIT_LAYOUT.furnaceCenterY;
    const d = FOUNDRY_PIT_LAYOUT.furnaceRadius * 2;

    this.addMesh("furnace-core", "cylinder", this.furnaceCoreMat, 0, y + 0.03, 0, d, 0.08, d, 0, 0, 0, this.root, false, false);
    this.addExactTorus("furnace-rim", ribMat, 0, y + 0.22, 0, FOUNDRY_PIT_LAYOUT.furnaceRadius + 0.12, 0.34, 48, 14, 0.8);

    this.addMesh("furnace-grate-a", "box", grateMat, 0, y + 0.09, 0, d, 0.12, 0.45);
    this.addMesh("furnace-grate-b", "box", grateMat, 0, y + 0.09, 0, 0.45, 0.12, d);
    this.addMesh("furnace-grate-c", "box", grateMat, 0, y + 0.09, 0, d * 0.94, 0.12, 0.32, 0, 45, 0);
    this.addMesh("furnace-grate-d", "box", grateMat, 0, y + 0.09, 0, d * 0.94, 0.12, 0.32, 0, -45, 0);

    const plumeGroup = new pc.Entity("furnace-plume-group");
    plumeGroup.enabled = false;
    this.root.addChild(plumeGroup);

    // 10 crisp licking real flame-tongue billboards (trimmed from 16 to cut active-furnace overdraw)
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const rad = i < 3 ? 0.9 : i < 7 ? 2.1 : 3.2;
      const b = new pc.Entity(`furnace-flame-${i}`);
      b.addComponent("render", { type: "plane", material: fireMat, castShadows: false, receiveShadows: false });
      plumeGroup.addChild(b);
      this.fireBillboards.push({
        entity: b,
        phase: (i * 0.23) % 1,
        speed: 1.15 + (i % 3) * 0.24,
        offsetX: Math.cos(ang) * rad,
        offsetZ: Math.sin(ang) * rad,
        baseWidth: 3.0 + (i % 3) * 0.95,
        baseHeight: 5.4 + (i % 3) * 1.4,
        swayPhase: i * 1.47
      });
    }

    // 14 tiny sharp fast-rising glowing ember sparks (prevents huge round bokeh blobs)
    for (let i = 0; i < 14; i++) {
      const s = new pc.Entity(`furnace-spark-${i}`);
      s.addComponent("render", { type: "plane", material: sparkMat, castShadows: false, receiveShadows: false });
      plumeGroup.addChild(s);
      this.emberSparks.push({
        entity: s,
        phase: (i * 0.17) % 1,
        speed: 0.85 + (i % 4) * 0.18,
        radius: 0.8 + (i % 5) * 0.68,
        angle: (i / 14) * Math.PI * 2,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (0.9 + (i % 3) * 0.4)
      });
    }

    // 5 dark billowing heat-smoke plumes curling upward past the flame tips
    for (let i = 0; i < 5; i++) {
      const sm = new pc.Entity(`furnace-smoke-${i}`);
      sm.addComponent("render", { type: "plane", material: smokeMat, castShadows: false, receiveShadows: false });
      plumeGroup.addChild(sm);
      this.furnaceSmoke.push({
        entity: sm,
        phase: i / 5,
        speed: 0.36 + (i % 3) * 0.08,
        offsetX: Math.cos(i * 1.1) * 1.6,
        offsetZ: Math.sin(i * 1.1) * 1.6
      });
    }

    const lightEntity = new pc.Entity("furnace-light");
    lightEntity.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.38, 0.08),
      intensity: 1.8,
      range: 36,
      castShadows: false
    });
    lightEntity.setPosition(0, y + 3.4, 0);
    this.root.addChild(lightEntity);
    this.entityCount++;

    const light = lightEntity.light;
    if (!light) {
      throw new Error("Failed to attach furnace point light");
    }

    return { plumeGroup, light };
  }

  private buildPickupPads(
    weaponPadMat: pc.StandardMaterial,
    utilityPadMat: pc.StandardMaterial
  ): void {
    const dockSet = makeRivetedSteelBeamSet(this.app.graphicsDevice, "#2E353E", 409);
    this.ownedTextures.push(dockSet.diffuse, dockSet.normal, dockSet.gloss);
    const dockSteelMat = new pc.StandardMaterial();
    dockSteelMat.diffuse = new pc.Color(1, 1, 1);
    dockSteelMat.diffuseMap = dockSet.diffuse;
    dockSteelMat.normalMap = dockSet.normal;
    dockSteelMat.bumpiness = 1.2;
    dockSteelMat.glossMap = dockSet.gloss;
    dockSteelMat.glossInvert = false;
    dockSteelMat.metalness = 0.82;
    dockSteelMat.gloss = 0.66;
    dockSteelMat.useMetalness = true;
    dockSteelMat.update();
    this.materials.push(dockSteelMat);

    for (const p of FOUNDRY_PIT_LAYOUT.pickupLocations) {
      const mat = p.slotType === "weapon" ? weaponPadMat : utilityPadMat;
      // Grounded heavy bolted steel supply dock base plate
      this.addMesh(
        `${p.id}-plate`,
        "cylinder",
        dockSteelMat,
        p.x,
        p.y + 0.04,
        p.z,
        2.95,
        0.08,
        2.95,
        0,
        0,
        0,
        this.root,
        false,
        true
      );
      // 4 angled anchor bumper latches around dock perimeter
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2 + Math.PI / 4;
        this.addMesh(
          `${p.id}-latch-${a}`,
          "box",
          dockSteelMat,
          p.x + Math.cos(ang) * 1.42,
          p.y + 0.1,
          p.z + Math.sin(ang) * 1.42,
          0.32,
          0.14,
          0.52,
          0,
          (-ang * 180) / Math.PI,
          0,
          this.root,
          true,
          true
        );
      }
      // Razor-thin recessed tactical LED rim (replaces thick floating donut)
      const ring = this.addExactTorus(
        p.id,
        mat,
        p.x,
        p.y + 0.095,
        p.z,
        1.32,
        0.042,
        36,
        8
      );
      this.pickupRings.push(ring);
    }
  }

  private buildIndustrialProps(
    craneMat: pc.StandardMaterial,
    ribMat: pc.StandardMaterial,
    steamMat: pc.StandardMaterial,
    skylineMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial
  ): void {
    // Overhead truss bridge cranes cast dramatic industrial shadows across the arena floor
    if (this.biome.showCranes) {
      const craneZPositions = [-22, 22];
      for (let i = 0; i < craneZPositions.length; i++) {
        const z = craneZPositions[i] ?? 0;
        const upper = this.addMesh(`crane-upper-${i}`, "box", craneMat, 0, 21.8, z, 144, 0.95, 2.2, 0, 0, 0, this.root, true, true);
        const lower = this.addMesh(`crane-lower-${i}`, "box", craneMat, 0, 19.6, z, 144, 0.8, 2.0, 0, 0, 0, this.root, true, true);
        const trolley = this.addMesh(`crane-trolley-${i}`, "box", ribMat, i === 0 ? -18 : 20, 18.6, z, 4.6, 1.9, 3.6, 0, 0, 0, this.root, true, true);
        const legL = this.addMesh(`crane-leg-l-${i}`, "box", ribMat, -70.2, 10.7, z, 1.5, 21.4, 2.2, 0, 0, 0, this.root, true, true);
        const legR = this.addMesh(`crane-leg-r-${i}`, "box", ribMat, 70.2, 10.7, z, 1.5, 21.4, 2.2, 0, 0, 0, this.root, true, true);
        this.overheadProps.push(upper, lower, trolley, legL, legR);
        for (let x = -60; x <= 60; x += 15) {
          const strut = this.addMesh(`crane-strut-${i}-${x}`, "box", craneMat, x, 20.7, z, 0.55, 2.3, 1.6, 0, 0, 28, this.root, true, true);
          this.overheadProps.push(strut);
        }
      }
    }

    // Legacy flat box/cone skylines removed — RealisticSkylineBuilder renders sculpted
    // alpine mountains, stratified red-rock mesas, glass curtain-wall skyscrapers,
    // and corrugated heavy industrial steel mills + banded smokestacks.
    void skylineMat;
    void hazardMat;

    const ventOrigins: ReadonlyArray<[number, number, number]> = [
      [-18, 0.6, -18],
      [18, 0.6, -18],
      [-18, 0.6, 18],
      [18, 0.6, 18]
    ];

    for (let v = 0; v < ventOrigins.length; v++) {
      const orig = ventOrigins[v];
      if (!orig) continue;
      for (let p = 0; p < 5; p++) {
        const entity = new pc.Entity(`steam-${v}-${p}`);
        entity.addComponent("render", {
          type: "plane",
          material: steamMat,
          castShadows: false,
          receiveShadows: false
        });
        this.root.addChild(entity);
        this.entityCount++;
        this.steamPuffs.push({
          entity,
          originX: orig[0],
          originY: orig[1],
          originZ: orig[2],
          phase: p / 5 + v * 0.17,
          speed: 0.28 + (p % 3) * 0.05,
          driftSign: v % 2 === 0 ? 1 : -1
        });
      }
    }
  }

  update(
    furnace: FurnaceStatus,
    cameraPos: pc.Vec3,
    dt: number,
    dynamicSnap?: DynamicArenaSnapshot,
    showCoreRing = false
  ): void {
    this.animTime += dt;
    this.coreControlRing.enabled = showCoreRing;
    this.skyDome.update(dt, cameraPos);

    if (dynamicSnap) {
      for (let i = 0; i < this.movingBarrierMeshes.length; i++) {
        const mesh = this.movingBarrierMeshes[i];
        const state = dynamicSnap.movingObstacles[i];
        if (!mesh || !state) continue;
        mesh.setPosition(state.x, 1.6, state.z);
        mesh.setLocalScale(state.halfWidth * 2, 3.2, state.halfDepth * 2);
      }

      const zone = dynamicSnap.hazardZones[0];
      if (zone) {
        this.hazardZoneMesh.enabled = true;
        this.hazardZoneMesh.setPosition(zone.x, 0.16, zone.z);
        this.hazardZoneMesh.setLocalScale(zone.radius * 2, 0.22, zone.radius * 2);
      } else {
        this.hazardZoneMesh.enabled = false;
      }
    }

    // Animate slowly churning cracked molten magma veins on the furnace floor
    const magmaScroll = this.animTime * (furnace.phase === "ACTIVE" ? 0.09 : 0.015);
    this.furnaceCoreMat.emissiveMapOffset.set(magmaScroll, magmaScroll * 0.65);

    // LEVEL 8 — Subsurface wind banners & furnace heat-shimmer collar ripples
    const fGlow = furnace.phase === "ACTIVE" ? 1.0 : furnace.phase === "WARNING" ? 0.55 : 0.08;
    this.sssBanners.update(
      dt,
      cameraPos,
      this.primaryKeyLight.entity.forward,
      this.app.scene.fog.color,
      this.app.scene.fog.density,
      fGlow
    );
    const showShimmer = this.specialtyEnabled && furnace.phase !== "IDLE";
    for (let r = 0; r < this.heatShimmerRings.length; r++) {
      const sh = this.heatShimmerRings[r];
      if (!sh) continue;
      sh.enabled = showShimmer;
      if (!showShimmer) continue;
      const phase = (this.animTime * 0.85 + r / this.heatShimmerRings.length) % 1;
      const sc = 0.92 + phase * 0.36;
      sh.setPosition(0, FOUNDRY_PIT_LAYOUT.furnaceCenterY + 0.3 + phase * 3.8, 0);
      sh.setLocalScale(sc, 1, sc);
    }
    if (showShimmer) {
      this.heatShimmerMat.opacity = 0.14 + fGlow * 0.22;
      this.heatShimmerMat.update();
    }

    if (furnace.phase === "ACTIVE") {
      const flicker =
        0.9 +
        Math.sin(this.animTime * 27) * 0.14 +
        Math.cos(this.animTime * 43) * 0.08;
      this.furnaceCoreMat.emissiveIntensity = (this.bloomEmissiveEnabled ? 5.8 : 3.4) * flicker;
      this.furnacePlumeGroup.enabled = true;
      const baseY = FOUNDRY_PIT_LAYOUT.furnaceCenterY;

      // Real multi-tongue flickering flames rising, swaying & tapering
      for (let i = 0; i < this.fireBillboards.length; i++) {
        const fb = this.fireBillboards[i];
        if (!fb) continue;
        fb.phase = (fb.phase + dt * fb.speed) % 1;
        const swayX = Math.sin(this.animTime * 3.8 + fb.swayPhase) * fb.phase * 1.15;
        const swayZ = Math.cos(this.animTime * 3.2 + fb.swayPhase) * fb.phase * 0.95;
        const py = baseY + fb.baseHeight * 0.34 + fb.phase * 4.4;
        const px = fb.offsetX * (1 - fb.phase * 0.38) + swayX;
        const pz = fb.offsetZ * (1 - fb.phase * 0.38) + swayZ;
        fb.entity.setPosition(px, py, pz);
        fb.entity.lookAt(cameraPos);
        fb.entity.rotateLocal(90, 0, Math.sin(this.animTime * 5 + fb.swayPhase) * 9);
        const w = fb.baseWidth * (0.72 + Math.sin(fb.phase * Math.PI) * 0.45);
        const h = fb.baseHeight * (0.8 + fb.phase * 0.55);
        fb.entity.setLocalScale(w, 1, h);
      }

      // Spiraling glowing ember sparks above the inferno
      for (let i = 0; i < this.emberSparks.length; i++) {
        const sp = this.emberSparks[i];
        if (!sp) continue;
        sp.phase = (sp.phase + dt * sp.speed) % 1;
        sp.angle += dt * sp.spinSpeed;
        const r = sp.radius * (1 + sp.phase * 0.85);
        sp.entity.setPosition(
          Math.cos(sp.angle) * r,
          baseY + 1.2 + sp.phase * 13.5,
          Math.sin(sp.angle) * r
        );
        sp.entity.lookAt(cameraPos);
        sp.entity.rotateLocal(90, 0, 0);
        const sc = (0.09 + (1 - sp.phase) * 0.1) * (0.85 + Math.sin(this.animTime * 18 + i) * 0.22);
        sp.entity.setLocalScale(sc, 1, sc * 2.6);
      }

      // Billowing dark heat smoke curling high above the flames
      for (let i = 0; i < this.furnaceSmoke.length; i++) {
        const sm = this.furnaceSmoke[i];
        if (!sm) continue;
        sm.phase = (sm.phase + dt * sm.speed) % 1;
        sm.entity.setPosition(
          sm.offsetX + Math.sin(this.animTime * 1.2 + i) * sm.phase * 2.6,
          baseY + 6.2 + sm.phase * 10.5,
          sm.offsetZ + Math.cos(this.animTime * 0.9 + i) * sm.phase * 2.2
        );
        sm.entity.lookAt(cameraPos);
        sm.entity.rotateLocal(90, 0, 0);
        const sc = 4.2 + sm.phase * 6.8;
        sm.entity.setLocalScale(sc, 1, sc);
      }

      this.furnaceLight.intensity = 6.2 * flicker;
      this.furnaceLight.color.set(
        this.arenaId === "frostbite" ? 0.35 : 1.0,
        this.arenaId === "frostbite" ? 0.8 : 0.34,
        this.arenaId === "frostbite" ? 1.0 : 0.06
      );
      this.beaconMat.emissive.set(1.0, 0.14, 0.08);
      this.beaconMat.emissiveIntensity = this.bloomEmissiveEnabled ? 4.8 : 3.0;
    } else if (furnace.phase === "WARNING") {
      const blink = Math.sin(this.animTime * 14) > 0 ? 1 : 0.25;
      this.furnaceCoreMat.emissiveIntensity = 1.45 + furnace.intensity * 2.6 * blink;
      this.furnacePlumeGroup.enabled = false;
      this.furnaceLight.intensity = 2.4 + 3.4 * blink;
      this.furnaceLight.color.set(1.0, 0.48, 0.08);
      this.beaconMat.emissive.set(1.0, 0.52, 0.08);
      this.beaconMat.emissiveIntensity = 0.8 + (this.bloomEmissiveEnabled ? 4.4 : 2.8) * blink;
    } else {
      const idleBreath = 0.9 + Math.sin(this.animTime * 1.8) * 0.24;
      this.furnaceCoreMat.emissiveIntensity = idleBreath * (this.bloomEmissiveEnabled ? 1.6 : 1.0);
      this.furnacePlumeGroup.enabled = false;
      this.furnaceLight.intensity = 1.65;
      this.furnaceLight.color.set(0.95, 0.4, 0.12);
      this.beaconMat.emissive.set(0.96, 0.52, 0.22);
      this.beaconMat.emissiveIntensity = this.bloomEmissiveEnabled ? 2.15 : 0.55;
    }

    // Preserve strong HDR bloom intensity so boost pad chevrons actually radiate crisp cyan glow!
    const boostBase = this.bloomEmissiveEnabled ? 2.95 : 1.15;
    const boostAmp = this.bloomEmissiveEnabled ? 0.65 : 0.35;
    this.boostMat.emissiveIntensity = boostBase + Math.sin(this.animTime * 6.5) * boostAmp;
    for (let i = 0; i < this.boostChevrons.length; i++) {
      const strip = this.boostChevrons[i];
      if (!strip) continue;
      const wave = 0.85 + Math.sin(this.animTime * 9 - i * 0.9) * 0.15;
      strip.setLocalScale(4.95 * wave, 0.05, 0.75);
    }

    for (let i = 0; i < this.overheadProps.length; i++) {
      const prop = this.overheadProps[i];
      if (!prop) continue;
      const p = prop.getPosition();
      const dx = p.x - cameraPos.x;
      const dz = p.z - cameraPos.z;
      prop.enabled = dx * dx + dz * dz < 260 * 260;
    }

    for (let i = 0; i < this.pickupRings.length; i++) {
      const ring = this.pickupRings[i];
      if (!ring) continue;
      const base = FOUNDRY_PIT_LAYOUT.pickupLocations[i];
      // Keep the razor-thin LED rim flush inside the bolted steel supply dock plate
      if (base) ring.setPosition(base.x, base.y + 0.095, base.z);
    }

    for (let i = 0; i < this.steamPuffs.length; i++) {
      const puff = this.steamPuffs[i];
      if (!puff) continue;
      const dx = puff.originX - cameraPos.x;
      const dz = puff.originZ - cameraPos.z;
      const visible = dx * dx + dz * dz < 125 * 125;
      puff.entity.enabled = visible;
      if (!visible) continue;

      puff.phase = (puff.phase + dt * puff.speed) % 1;
      const height = puff.phase * 8.2;
      const scale = 2.6 + puff.phase * 5.2;
      puff.entity.setPosition(
        puff.originX + Math.sin(this.animTime * 1.1 + i) * puff.phase * 1.3 * puff.driftSign,
        puff.originY + height,
        puff.originZ + Math.cos(this.animTime * 0.9 + i) * puff.phase * 0.8
      );
      puff.entity.lookAt(cameraPos);
      puff.entity.rotateLocal(90, 0, 0);
      puff.entity.setLocalScale(scale, 1, scale);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.instancedArch.destroy();
    this.sssBanners.destroy();
    this.realisticSkyline.destroy();
    this.skyDome.destroy();
    for (const mat of this.materials) mat.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    for (const tex of this.ownedTextures) tex.destroy();
    this.root.destroy();
  }
}
