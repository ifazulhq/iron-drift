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
    // Wet glossy rain-slick tarmac reflecting Shanghai Bund night skyline
    floor: { cat: "arena", name: "asphalt_pit_lane", rx: 14, ry: 14, bump: 0.6, tintHex: "#8C92A0", metalness: 0.22, gloss: 0.72 },
    track: { cat: "arena", name: "concrete_wall_005", rx: 2, ry: 14, bump: 0.45, tintHex: "#7A8396", metalness: 0.18, gloss: 0.68 },
    wall: { cat: "arena", name: "concrete_wall_005", rx: 8, ry: 1.6, bump: 0.85, tintHex: "#9DA4B2", metalness: 0.12, gloss: 0.8 },
    bunker: { cat: "arena", name: "concrete_wall_005", rx: 3, ry: 1.3, bump: 0.9, tintHex: "#A8AFBC", metalness: 0.15, gloss: 0.78 },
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
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly meshes: pc.Mesh[] = [];
  private readonly ownedTextures: pc.Texture[] = [];
  private readonly furnaceCoreMat: pc.StandardMaterial;
  private readonly furnacePlumeGroup: pc.Entity;
  private readonly furnaceLight: pc.LightComponent;
  private readonly beaconMat: pc.StandardMaterial;
  private readonly boostMat: pc.StandardMaterial;
  private readonly pickupRings: pc.Entity[] = [];
  private readonly boostChevrons: pc.Entity[] = [];
  private readonly movingBarrierMeshes: pc.Entity[] = [];
  private readonly hazardZoneMesh: pc.Entity;
  private readonly coreControlRing: pc.Entity;
  private readonly steamPuffs: SteamPuff[] = [];
  private readonly fireBillboards: FireBillboard[] = [];
  private readonly overheadProps: pc.Entity[] = [];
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
      arenaId === "dust_devil" ? 0.12 : 0.78,
      0.42
    );
    const hazardMat = createMat(pal.accentHex, 0.22, 0.42, pal.accentHex, arenaId === "neon_district" ? 1.15 : 0.16);
    const craneMat = createMat(
      arenaId === "frostbite" ? "#4F6474" : "#9E5C24",
      0.58,
      0.38
    );
    const weaponPadMat = createMat(pal.accentHex, 0.2, 0.72, pal.accentHex, 1.4);
    const utilityPadMat = createMat(COLOR_PALETTE.secondary, 0.2, 0.72, COLOR_PALETTE.secondary, 1.4);
    const barrierMat = createMat("#4A525C", 0.78, 0.48, pal.accentHex, 0.42);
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
    const fireTex = makeSoftCloudTexture(
      app.graphicsDevice,
      arenaId === "frostbite" ? "rgba(180,235,255,0.85)" : arenaId === "neon_district" ? "rgba(220,120,255,0.85)" : "rgba(255,220,120,0.88)",
      arenaId === "frostbite" ? "rgba(60,180,255,0.42)" : arenaId === "neon_district" ? "rgba(120,30,220,0.42)" : "rgba(255,95,24,0.45)"
    );
    this.ownedTextures.push(steamTex, fireTex);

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
    fireMat.diffuse = new pc.Color().fromString(pal.hazardHex);
    fireMat.emissive = new pc.Color().fromString(pal.hazardHex);
    fireMat.emissiveMap = fireTex;
    fireMat.emissiveIntensity = 2.6;
    fireMat.opacityMap = fireTex;
    fireMat.opacityMapChannel = "a";
    fireMat.blendType = pc.BLEND_ADDITIVEALPHA;
    fireMat.depthWrite = false;
    fireMat.cull = pc.CULLFACE_NONE;
    fireMat.update();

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
    signMat.emissiveIntensity = arenaId === "neon_district" ? 0.72 : 0.28;
    signMat.metalness = 0.25;
    signMat.gloss = 0.4;
    signMat.useMetalness = true;
    signMat.update();

    this.furnaceCoreMat = createMat("#2E1206", 0.2, 0.4, pal.hazardHex, 0.55);
    this.beaconMat = createMat("#4A341F", 0.2, 0.7, pal.accentHex, 0.55);
    this.boostMat = createMat(COLOR_PALETTE.secondary, 0.15, 0.75, COLOR_PALETTE.secondary, 1.5);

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
    const { plumeGroup, light } = this.buildFurnaceHazard(ribMat, grateMat, fireMat);
    this.furnacePlumeGroup = plumeGroup;
    this.furnaceLight = light;
    this.buildPickupPads(weaponPadMat, utilityPadMat);
    this.buildIndustrialProps(craneMat, ribMat, steamMat, skylineMat, hazardMat);

    // Phase 11.5 — Dynamic patrolling blast-shield barriers
    for (let i = 0; i < 2; i++) {
      const barrier = this.addMesh(
        `dynamic-barrier-${i}`,
        "box",
        barrierMat,
        0,
        1.6,
        i === 0 ? -26 : 26,
        7.0,
        3.2,
        2.8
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

    if (this.assetLoader) {
      void this.loadBiomeTextures(floorMat, trackMat, wallMat, bunkerMat, deckMat, rampMat, grateMat);
      void this.loadPhotogrammetryProps();
    }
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
    grateMat: pc.StandardMaterial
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
        const prep = (t: pc.Texture): void => {
          t.addressU = pc.ADDRESS_REPEAT;
          t.addressV = pc.ADDRESS_REPEAT;
          t.anisotropy = 8;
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
      bind(floorMat, this.biome.floor),
      bind(trackMat, this.biome.track),
      bind(wallMat, this.biome.wall),
      bind(bunkerMat, this.biome.bunker),
      bind(deckMat, this.biome.deck),
      bind(rampMat, this.biome.ramp),
      bind(grateMat, this.biome.grate)
    ]);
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

      // Photorealistic Jersey road barriers flanking outer wall edges
      const barrierCoords: ReadonlyArray<[number, number, number]> = [
        [-22, -66.5, 0],
        [22, -66.5, 0],
        [-22, 66.5, 180],
        [22, 66.5, 180],
        [-66.5, -20, 90],
        [-66.5, 20, 90],
        [66.5, -20, -90],
        [66.5, 20, -90]
      ];
      barrierCoords.forEach(([x, z, ry], i) => {
        place("prop-concrete-barrier", x, 0.02, z, ry, 1.85, `jersey-${i}`);
      });

      // Rusted steel 55-gallon drum clusters tucked into outer bunker alcoves
      const drumClusters: ReadonlyArray<[number, number]> = [
        [-43.5, -36],
        [43.5, -36],
        [-43.5, 36],
        [43.5, 36],
        [-64, -8],
        [64, 8]
      ];
      drumClusters.forEach(([cx, cz], i) => {
        place("prop-barrel", cx, 0.02, cz, i * 42, 1.28, `drum-a-${i}`);
        place("prop-barrel", cx + 0.95, 0.02, cz + 0.45, i * 87, 1.28, `drum-b-${i}`);
        place("prop-barrel", cx + 0.35, 0.02, cz - 0.92, i * 19, 1.28, `drum-c-${i}`);
      });

      // Tripod industrial work floodlights at the 4 central deck corners (base lifted +0.77*scale!)
      const pHalf = FOUNDRY_PIT_LAYOUT.platformHalfSize;
      const pY = FOUNDRY_PIT_LAYOUT.platformHeight;
      const lightScale = 1.15;
      const lightLift = 0.77 * lightScale;
      const corners: ReadonlyArray<[number, number, number]> = [
        [-pHalf + 2.4, -pHalf + 2.4, 45],
        [pHalf - 2.4, -pHalf + 2.4, -45],
        [-pHalf + 2.4, pHalf - 2.4, 135],
        [pHalf - 2.4, pHalf - 2.4, -135]
      ];
      corners.forEach(([x, z, ry], i) => {
        place("prop-floodlight", x, pY + lightLift, z, ry, lightScale, `floodlight-${i}`);
      });

      // Real photogrammetry boulders framing Dust Devil canyon & Frostbite glacial rim
      if (this.arenaId === "dust_devil" || this.arenaId === "frostbite") {
        const rockCoords: ReadonlyArray<[number, number, number, number]> = [
          [-56, -52, 4.2, 18],
          [54, -54, 4.8, 120],
          [-58, 52, 3.8, 240],
          [56, 50, 4.5, 65],
          [-84, -34, 8.5, 40],
          [86, 30, 9.5, 195],
          [32, -88, 10.5, 85],
          [-34, 86, 9.0, 290]
        ];
        rockCoords.forEach(([x, z, sc, ry], i) => {
          place("prop-boulder", x, sc * 0.04, z, ry, sc, `boulder-${i}`);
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
        0.28,
        0.22,
        0,
        wall.yawDeg,
        0,
        this.root,
        false,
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
      const pitchDeg = Math.atan2(pH, horizLen) * RAD_TO_DEG;

      const cx = (r.minX + r.maxX) * 0.5;
      const cz = (r.minZ + r.maxZ) * 0.5;

      let rx = 0;
      let ry = 0;
      if (r.axis === "north") rx = pitchDeg;
      else if (r.axis === "south") rx = -pitchDeg;
      else if (r.axis === "west") {
        ry = 90;
        rx = pitchDeg;
      } else {
        ry = -90;
        rx = pitchDeg;
      }

      const thickness = 0.5;
      this.addMesh(
        r.id,
        "box",
        rampMat,
        cx,
        pH * 0.5 - thickness * 0.45,
        cz,
        width,
        thickness,
        slopeLen,
        rx,
        ry,
        0
      );

      if (r.axis === "north" || r.axis === "south") {
        this.addMesh(`${r.id}-rail-l`, "box", steelMat, cx - width * 0.5, pH * 0.5 + 0.15, cz, 0.4, 0.65, slopeLen, rx, 0, 0);
        this.addMesh(`${r.id}-rail-r`, "box", steelMat, cx + width * 0.5, pH * 0.5 + 0.15, cz, 0.4, 0.65, slopeLen, rx, 0, 0);
      } else {
        this.addMesh(`${r.id}-rail-l`, "box", steelMat, cx, pH * 0.5 + 0.15, cz - width * 0.5, 0.4, 0.65, slopeLen, rx, ry, 0);
        this.addMesh(`${r.id}-rail-r`, "box", steelMat, cx, pH * 0.5 + 0.15, cz + width * 0.5, 0.4, 0.65, slopeLen, rx, ry, 0);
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
      this.addMesh(`${obs.id}-stripe`, "box", hazardMat, cx, 1.15, cz, sx + 0.12, 0.24, sz + 0.12, 0, 0, 0, this.root, false, true);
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
    fireMat: pc.StandardMaterial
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
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rad = i % 2 === 0 ? 1.4 : 2.8;
      const b = new pc.Entity(`furnace-fire-${i}`);
      b.addComponent("render", { type: "plane", material: fireMat, castShadows: false, receiveShadows: false });
      b.setLocalScale(6.2, 1, 7.6);
      plumeGroup.addChild(b);
      this.fireBillboards.push({
        entity: b,
        phase: i / 8,
        speed: 0.95 + (i % 3) * 0.18,
        offsetX: Math.cos(ang) * rad,
        offsetZ: Math.sin(ang) * rad
      });
    }

    const lightEntity = new pc.Entity("furnace-light");
    lightEntity.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.38, 0.08),
      intensity: 1.8,
      range: 32,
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
    for (const p of FOUNDRY_PIT_LAYOUT.pickupLocations) {
      const mat = p.slotType === "weapon" ? weaponPadMat : utilityPadMat;
      const ring = this.addExactTorus(
        p.id,
        mat,
        p.x,
        p.y + 0.28,
        p.z,
        1.48,
        0.1,
        36,
        10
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
    // Overhead truss bridge cranes only in industrial & arctic depot arenas
    if (this.biome.showCranes) {
      const craneZPositions = [-22, 22];
      for (let i = 0; i < craneZPositions.length; i++) {
        const z = craneZPositions[i] ?? 0;
        const upper = this.addMesh(`crane-upper-${i}`, "box", craneMat, 0, 21.8, z, 144, 0.9, 2.2, 0, 0, 0, this.root, false, false);
        const lower = this.addMesh(`crane-lower-${i}`, "box", craneMat, 0, 19.6, z, 144, 0.75, 2.0, 0, 0, 0, this.root, false, false);
        const trolley = this.addMesh(`crane-trolley-${i}`, "box", ribMat, i === 0 ? -18 : 20, 18.6, z, 4.6, 1.9, 3.6, 0, 0, 0, this.root, false, false);
        this.overheadProps.push(upper, lower, trolley);
        for (let x = -60; x <= 60; x += 15) {
          const strut = this.addMesh(`crane-strut-${i}-${x}`, "box", craneMat, x, 20.7, z, 0.55, 2.3, 1.6, 0, 0, 28, this.root, false, false);
          this.overheadProps.push(strut);
        }
      }
    }

    // Biome-specific real-world distant skyline beyond perimeter walls
    if (this.biome.skylineKind === "city") {
      const towers: ReadonlyArray<[number, number, number, number, number]> = [
        [-88, -88, 16, 62, 16],
        [-42, -98, 22, 84, 18],
        [18, -96, 18, 72, 16],
        [78, -90, 20, 92, 18],
        [98, -22, 16, 68, 22],
        [94, 48, 20, 58, 18],
        [-96, 26, 18, 74, 20],
        [-78, 92, 22, 66, 18],
        [36, 98, 24, 80, 18]
      ];
      towers.forEach(([x, z, w, h, d], i) => {
        const t = this.addMesh(`city-tower-${i}`, "box", skylineMat, x, h * 0.5, z, w, h, d, 0, 0, 0, this.root, false, false);
        const strip = this.addMesh(`city-strip-${i}`, "box", hazardMat, x, h - 2.2, z, w + 0.3, 0.7, d + 0.3, 0, 0, 0, this.root, false, false);
        this.overheadProps.push(t, strip);
      });
    } else if (this.biome.skylineKind === "mesa") {
      const mesas: ReadonlyArray<[number, number, number, number, number]> = [
        [-92, -88, 44, 28, 32],
        [0, -108, 62, 34, 28],
        [92, -84, 42, 24, 38],
        [106, 18, 32, 30, 56],
        [-106, 22, 34, 26, 52],
        [78, 98, 48, 22, 30],
        [-80, 98, 46, 26, 30]
      ];
      mesas.forEach(([x, z, w, h, d], i) => {
        const m = this.addMesh(`mesa-${i}`, "box", skylineMat, x, h * 0.5 - 2, z, w, h, d, 0, i * 19, 0, this.root, false, false);
        this.overheadProps.push(m);
      });
    } else if (this.biome.skylineKind === "peaks") {
      const peaks: ReadonlyArray<[number, number, number, number]> = [
        [-96, -86, 46, 44],
        [-18, -112, 54, 52],
        [84, -92, 50, 48],
        [110, 12, 48, 42],
        [-110, 18, 48, 46],
        [76, 100, 44, 38],
        [-72, 104, 46, 42]
      ];
      peaks.forEach(([x, z, r, h], i) => {
        const p = this.addMesh(`peak-${i}`, "cone", skylineMat, x, h * 0.5 - 2, z, r, h, r, 0, i * 27, 0, this.root, false, false);
        this.overheadProps.push(p);
      });
    } else {
      const stackCoords: ReadonlyArray<[number, number, number, number]> = [
        [-86, -86, 6.2, 38],
        [86, -86, 5.4, 34],
        [-86, 86, 5.8, 32],
        [86, 86, 6.6, 42],
        [0, -98, 9.5, 26],
        [-98, 0, 8.0, 22]
      ];
      for (let i = 0; i < stackCoords.length; i++) {
        const sc = stackCoords[i];
        if (!sc) continue;
        const stack = this.addMesh(`vent-stack-${i}`, "cylinder", ribMat, sc[0], sc[3] * 0.5, sc[1], sc[2], sc[3], sc[2], 0, 0, 0, this.root, false, false);
        this.overheadProps.push(stack);
      }
    }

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

    if (furnace.phase === "ACTIVE") {
      const flicker = 0.88 + Math.sin(this.animTime * 26) * 0.18;
      this.furnaceCoreMat.emissiveIntensity = 3.2 * flicker;
      this.furnacePlumeGroup.enabled = true;
      const baseY = FOUNDRY_PIT_LAYOUT.furnaceCenterY;
      for (let i = 0; i < this.fireBillboards.length; i++) {
        const fb = this.fireBillboards[i];
        if (!fb) continue;
        fb.phase = (fb.phase + dt * fb.speed) % 1;
        const py = baseY + 1.4 + fb.phase * 7.8;
        const px = fb.offsetX * (1 - fb.phase * 0.25);
        const pz = fb.offsetZ * (1 - fb.phase * 0.25);
        fb.entity.setPosition(px, py, pz);
        fb.entity.lookAt(cameraPos);
        fb.entity.rotateLocal(90, 0, 0);
        const sc = 4.6 + fb.phase * 4.4;
        fb.entity.setLocalScale(sc, 1, sc * 1.25);
      }
      this.furnaceLight.intensity = 5.4 * flicker;
      this.furnaceLight.color.set(1.0, 0.28, 0.06);
      this.beaconMat.emissive.set(1.0, 0.14, 0.08);
      this.beaconMat.emissiveIntensity = 3.0;
    } else if (furnace.phase === "WARNING") {
      const blink = Math.sin(this.animTime * 14) > 0 ? 1 : 0.25;
      this.furnaceCoreMat.emissiveIntensity = 1.0 + furnace.intensity * 1.8 * blink;
      this.furnacePlumeGroup.enabled = false;
      this.furnaceLight.intensity = 1.8 + 2.6 * blink;
      this.furnaceLight.color.set(1.0, 0.48, 0.08);
      this.beaconMat.emissive.set(1.0, 0.52, 0.08);
      this.beaconMat.emissiveIntensity = 0.5 + 2.8 * blink;
    } else {
      const idleBreath = 0.45 + Math.sin(this.animTime * 1.8) * 0.12;
      this.furnaceCoreMat.emissiveIntensity = idleBreath;
      this.furnacePlumeGroup.enabled = false;
      this.furnaceLight.intensity = 1.15;
      this.furnaceLight.color.set(0.95, 0.4, 0.12);
      this.beaconMat.emissive.set(0.91, 0.46, 0.2);
      this.beaconMat.emissiveIntensity = 0.35;
    }

    this.boostMat.emissiveIntensity = 1.15 + Math.sin(this.animTime * 6.5) * 0.35;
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

    const bob = Math.sin(this.animTime * 3.0) * 0.12;
    for (let i = 0; i < this.pickupRings.length; i++) {
      const ring = this.pickupRings[i];
      if (!ring) continue;
      const base = FOUNDRY_PIT_LAYOUT.pickupLocations[i];
      if (base) ring.setPosition(base.x, base.y + 0.36 + bob, base.z);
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
    for (const mat of this.materials) mat.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    for (const tex of this.ownedTextures) tex.destroy();
    this.root.destroy();
  }
}
