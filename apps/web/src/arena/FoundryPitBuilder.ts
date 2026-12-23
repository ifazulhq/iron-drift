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

function makeArenaSignTexture(device: pc.GraphicsDevice, title: string, accentHex: string): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#14171B";
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 1024, 16);
    ctx.fillRect(0, 240, 1024, 16);
    ctx.fillStyle = "#F2F2EF";
    ctx.font = "800 94px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 512, 118);
    ctx.fillStyle = "#969DA3";
    ctx.font = "700 32px 'Inter', system-ui, sans-serif";
    ctx.fillText("COMBAT ARENA  ·  CAUTION: CENTRAL HAZARD", 512, 190);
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
 * Returns the CC0 Poly Haven HDRI manifest ID best suited to each arena mood.
 */
export function getArenaHdriAssetId(arenaId: ArenaId): string {
  switch (arenaId) {
    case "dust_devil":
      return "hdri-desert-road";
    case "frostbite":
      return "hdri-hangar";
    case "neon_district":
    case "foundry_pit":
    default:
      return "hdri-foundry-sunset";
  }
}

/**
 * Builds The Foundry Pit (140m x 140m octagonal industrial combat arena)
 * strictly from FOUNDRY_PIT_LAYOUT so visual geometry and physics stay 1:1.
 *
 * Uses shared CC0 Poly Haven PBR textures, exact procedural torus/ring meshes
 * (fixing the uniform-scale torus bloat bug), camera-facing soft steam & fire
 * billboards, truss-braced overhead cranes, industrial skyline silhouettes,
 * and balanced sunset/sky bounce lighting so zero walls collapse into pitch black.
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

  constructor(
    private readonly app: pc.Application,
    arenaId: ArenaId = "foundry_pit",
    private readonly assetLoader?: AssetLoader
  ) {
    this.arenaId = arenaId;
    const arenaCfg = getArenaConfig(arenaId);
    const pal = arenaCfg.palette;
    this.root = new pc.Entity("foundry-pit-root");
    this.app.root.addChild(this.root);

    // Shared PBR material palette driven by ArenaDefinition (CC0 maps bound asynchronously)
    const floorMat = createMat(
      arenaId === "foundry_pit" ? "#7C7E80" : pal.floorHex,
      arenaId === "frostbite" ? 0.5 : 0.14,
      arenaId === "frostbite" ? 0.65 : 0.3
    );
    const laneMat = createMat(
      arenaId === "foundry_pit" ? "#8E8F90" : pal.wallHex,
      0.1,
      0.26
    );
    const steelMat = createMat(
      arenaId === "foundry_pit" ? "#687078" : pal.wallHex,
      0.68,
      0.42
    );
    const ribMat = createMat("#414850", 0.85, 0.54);
    const deckMat = createMat(
      arenaId === "foundry_pit" ? "#64696E" : pal.floorHex,
      0.72,
      0.46
    );
    const rampMat = createMat(
      arenaId === "foundry_pit" ? "#70747A" : pal.wallHex,
      0.66,
      0.42
    );
    const bunkerMat = createMat(
      arenaId === "foundry_pit" ? "#84807A" : pal.wallHex,
      0.18,
      0.26
    );
    const grateMat = createMat("#786E66", 0.78, 0.42);
    const hazardMat = createMat(pal.accentHex, 0.25, 0.48, pal.accentHex, 0.32);
    const craneMat = createMat(pal.accentHex, 0.58, 0.38);
    const weaponPadMat = createMat(pal.accentHex, 0.2, 0.72, pal.accentHex, 1.3);
    const utilityPadMat = createMat(COLOR_PALETTE.secondary, 0.2, 0.72, COLOR_PALETTE.secondary, 1.3);
    const barrierMat = createMat("#4A525C", 0.82, 0.48, pal.accentHex, 0.48);

    const zoneMat = createMat(pal.hazardHex, 0.1, 0.6, pal.hazardHex, 1.9);
    zoneMat.opacity = 0.26;
    zoneMat.blendType = pc.BLEND_NORMAL;
    zoneMat.depthWrite = false;
    zoneMat.update();

    const coreRingMat = createMat(COLOR_PALETTE.secondary, 0.1, 0.8, COLOR_PALETTE.secondary, 2.2);
    coreRingMat.opacity = 0.32;
    coreRingMat.blendType = pc.BLEND_NORMAL;
    coreRingMat.depthWrite = false;
    coreRingMat.update();

    // Soft feathered procedural textures for steam & additive furnace flames
    const steamTex = makeSoftCloudTexture(
      app.graphicsDevice,
      "rgba(218,224,230,0.42)",
      "rgba(180,188,196,0.18)"
    );
    const fireTex = makeSoftCloudTexture(
      app.graphicsDevice,
      "rgba(255,220,120,0.85)",
      "rgba(255,95,24,0.45)"
    );
    this.ownedTextures.push(steamTex, fireTex);

    const steamMat = new pc.StandardMaterial();
    steamMat.diffuse = new pc.Color(0.88, 0.9, 0.94);
    steamMat.emissive = new pc.Color(0.28, 0.3, 0.34);
    steamMat.opacityMap = steamTex;
    steamMat.opacityMapChannel = "a";
    steamMat.opacity = 0.55;
    steamMat.blendType = pc.BLEND_NORMAL;
    steamMat.depthWrite = false;
    steamMat.cull = pc.CULLFACE_NONE;
    steamMat.update();

    const fireMat = new pc.StandardMaterial();
    fireMat.diffuse = new pc.Color(1.0, 0.55, 0.15);
    fireMat.emissive = new pc.Color(1.0, 0.42, 0.08);
    fireMat.emissiveMap = fireTex;
    fireMat.emissiveIntensity = 2.6;
    fireMat.opacityMap = fireTex;
    fireMat.opacityMapChannel = "a";
    fireMat.blendType = pc.BLEND_ADDITIVEALPHA;
    fireMat.depthWrite = false;
    fireMat.cull = pc.CULLFACE_NONE;
    fireMat.update();

    const signTex = makeArenaSignTexture(app.graphicsDevice, arenaCfg.name, pal.accentHex);
    this.ownedTextures.push(signTex);
    const signMat = new pc.StandardMaterial();
    signMat.diffuseMap = signTex;
    signMat.emissiveMap = signTex;
    signMat.emissiveIntensity = 0.3;
    signMat.metalness = 0.3;
    signMat.gloss = 0.4;
    signMat.useMetalness = true;
    signMat.update();

    this.furnaceCoreMat = createMat("#3A1206", 0.2, 0.4, pal.hazardHex, 0.55);
    this.beaconMat = createMat("#4A341F", 0.2, 0.7, pal.accentHex, 0.45);
    this.boostMat = createMat(COLOR_PALETTE.secondary, 0.15, 0.75, COLOR_PALETTE.secondary, 1.5);

    this.materials.push(
      floorMat,
      laneMat,
      steelMat,
      ribMat,
      deckMat,
      rampMat,
      bunkerMat,
      grateMat,
      hazardMat,
      craneMat,
      weaponPadMat,
      utilityPadMat,
      barrierMat,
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
    this.buildFloor(floorMat, laneMat, hazardMat);
    this.buildPerimeterWalls(steelMat, ribMat, hazardMat, signMat);
    this.buildCentralPlatformAndRamps(deckMat, rampMat, steelMat, hazardMat);
    this.buildBunkers(bunkerMat, ribMat, hazardMat);
    this.buildBoostPads(ribMat);
    const { plumeGroup, light } = this.buildFurnaceHazard(ribMat, grateMat, fireMat);
    this.furnacePlumeGroup = plumeGroup;
    this.furnaceLight = light;
    this.buildPickupPads(weaponPadMat, utilityPadMat);
    this.buildIndustrialProps(craneMat, ribMat, steamMat);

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

    // Phase 11.5 — Rotating outer hazard zone disc
    this.hazardZoneMesh = this.addMesh(
      "dynamic-hazard-zone",
      "cylinder",
      zoneMat,
      0,
      0.16,
      0,
      15,
      0.2,
      15
    );
    this.hazardZoneMesh.enabled = false;

    // Phase 11.4 — Core Control central capture ring
    this.coreControlRing = this.addMesh(
      "core-control-ring",
      "cylinder",
      coreRingMat,
      0,
      2.62,
      0,
      24,
      0.15,
      24
    );
    this.coreControlRing.enabled = false;

    if (this.assetLoader) {
      void this.loadArenaTextures(floorMat, laneMat, steelMat, deckMat, rampMat, bunkerMat, grateMat);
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

  private async loadArenaTextures(
    floorMat: pc.StandardMaterial,
    laneMat: pc.StandardMaterial,
    steelMat: pc.StandardMaterial,
    deckMat: pc.StandardMaterial,
    rampMat: pc.StandardMaterial,
    bunkerMat: pc.StandardMaterial,
    grateMat: pc.StandardMaterial
  ): Promise<void> {
    if (!this.assetLoader) return;

    const bind = async (
      mat: pc.StandardMaterial,
      cat: "arena" | "garage",
      name: string,
      rx: number,
      ry: number,
      bumpiness: number
    ): Promise<void> => {
      try {
        const [d, n, r] = await Promise.all([
          this.assetLoader!.loadFromManifest(`tex-${cat}-${name}-diffuse`),
          this.assetLoader!.loadFromManifest(`tex-${cat}-${name}-nor_gl`),
          this.assetLoader!.loadFromManifest(`tex-${cat}-${name}-rough`)
        ]);
        if (this.destroyed) return;
        const prep = (t: pc.Texture): void => {
          t.addressU = pc.ADDRESS_REPEAT;
          t.addressV = pc.ADDRESS_REPEAT;
          t.anisotropy = 4;
        };
        const dt = d.resource as pc.Texture;
        const nt = n.resource as pc.Texture;
        const rt = r.resource as pc.Texture;
        if (dt) {
          prep(dt);
          mat.diffuseMap = dt;
          mat.diffuseMapTiling.set(rx, ry);
        }
        if (nt) {
          prep(nt);
          mat.normalMap = nt;
          mat.normalMapTiling.set(rx, ry);
          mat.bumpiness = bumpiness;
        }
        if (rt) {
          prep(rt);
          mat.glossMap = rt;
          mat.glossMapTiling.set(rx, ry);
          mat.glossInvert = true;
          mat.gloss = 1.0;
        }
        mat.update();
      } catch (err) {
        console.warn(`[FoundryPitBuilder] Texture set "${name}" failed:`, err);
      }
    };

    await Promise.all([
      bind(floorMat, "arena", "asphalt_floor", 20, 20, 0.55),
      bind(laneMat, "garage", "brushed_concrete", 10, 2, 0.4),
      bind(steelMat, "garage", "corrugated_iron", 10, 2, 0.8),
      bind(deckMat, "garage", "metal_plate_02", 6, 6, 0.45),
      bind(rampMat, "garage", "metal_plate_02", 2, 3, 0.4),
      bind(bunkerMat, "arena", "factory_wall", 3, 1.5, 0.72),
      bind(grateMat, "arena", "metal_grate_rusty", 3, 3, 0.75)
    ]);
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
    const pal = getArenaConfig(this.arenaId).palette;
    const fogColor =
      this.arenaId === "foundry_pit"
        ? new pc.Color(0.24, 0.21, 0.2)
        : new pc.Color().fromString(pal.skyHex);

    // Balanced daylight/sunset ambient bounce so opposite walls stay crisp & readable
    this.app.scene.ambientLight =
      this.arenaId === "frostbite"
        ? new pc.Color(0.45, 0.52, 0.6)
        : this.arenaId === "dust_devil"
          ? new pc.Color(0.52, 0.43, 0.34)
          : this.arenaId === "neon_district"
            ? new pc.Color(0.28, 0.3, 0.44)
            : new pc.Color(0.42, 0.39, 0.37);

    this.app.scene.fog.type = pc.FOG_EXP2;
    this.app.scene.fog.color.copy(fogColor);
    this.app.scene.fog.density = this.arenaId === "dust_devil" ? 0.0038 : 0.0024;

    const keyLight = new pc.Entity("foundry-key-light");
    keyLight.addComponent("light", {
      type: "directional",
      color: new pc.Color(1.0, 0.87, 0.72),
      intensity: 2.35,
      castShadows: false
    });
    keyLight.setEulerAngles(48, 36, 0);
    this.root.addChild(keyLight);

    const coolRim = new pc.Entity("foundry-rim-light");
    coolRim.addComponent("light", {
      type: "directional",
      color: new pc.Color(0.68, 0.84, 1.0),
      intensity: 1.05,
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
    laneMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial
  ): void {
    const size = FOUNDRY_PIT_LAYOUT.apothem * 2 + 20;
    // Main textured asphalt pit floor
    this.addMesh("floor-main", "plane", floorMat, 0, 0, 0, size, 1, size, 0, 0, 0, this.root, false, true);

    // Crisp flat painted track rings (FIXED: exact ringRadius/tubeRadius, zero lava-donut bloat!)
    this.addExactTorus("lane-ring-inner", laneMat, 0, 0.015, 0, 32, 0.45, 72, 8, 0.08);
    this.addExactTorus("lane-ring-outer", hazardMat, 0, 0.018, 0, 52, 0.24, 80, 8, 0.1);

    // Cross axis concrete track strips leading to the 4 ramps
    this.addMesh("track-ns", "plane", laneMat, 0, 0.012, 0, 11.2, 1, 138, 0, 0, 0, this.root, false, true);
    this.addMesh("track-ew", "plane", laneMat, 0, 0.012, 0, 138, 1, 11.2, 0, 0, 0, this.root, false, true);
  }

  private buildPerimeterWalls(
    steelMat: pc.StandardMaterial,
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
        steelMat,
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

      // Lower caution band right at eye level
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
        false,
        true
      );

      // Upper steel coping rail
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

      // Slanted steel buttress ribs along each wall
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

      // Arena signage banners mounted on N & S cardinal walls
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
      if (r.axis === "north") {
        rx = pitchDeg;
      } else if (r.axis === "south") {
        rx = -pitchDeg;
      } else if (r.axis === "west") {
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
      this.addMesh(`beacon-post-${i}`, "cylinder", steelMat, cp[0], pH + 1.9, cp[1], 0.42, 3.8, 0.42);
      this.addMesh(`beacon-cage-${i}`, "box", steelMat, cp[0], pH + 3.65, cp[1], 0.85, 0.14, 0.85);
      this.addMesh(`beacon-bulb-${i}`, "sphere", this.beaconMat, cp[0], pH + 3.95, cp[1], 0.72, 0.72, 0.72, 0, 0, 0, this.root, false, false);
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
      this.addMesh(`${obs.id}-stripe`, "box", hazardMat, cx, 1.15, cz, sx + 0.12, 0.26, sz + 0.12, 0, 0, 0, this.root, false, true);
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

    // Glowing furnace core plate embedded in central deck
    this.addMesh("furnace-core", "cylinder", this.furnaceCoreMat, 0, y + 0.03, 0, d, 0.08, d, 0, 0, 0, this.root, false, false);
    // Exact heavy steel containment collar (fixed torus proportions!)
    this.addExactTorus("furnace-rim", ribMat, 0, y + 0.22, 0, FOUNDRY_PIT_LAYOUT.furnaceRadius + 0.12, 0.34, 48, 14, 0.8);

    // Industrial rusty grate crossbars over the furnace pit
    this.addMesh("furnace-grate-a", "box", grateMat, 0, y + 0.09, 0, d, 0.12, 0.45);
    this.addMesh("furnace-grate-b", "box", grateMat, 0, y + 0.09, 0, 0.45, 0.12, d);
    this.addMesh("furnace-grate-c", "box", grateMat, 0, y + 0.09, 0, d * 0.94, 0.12, 0.32, 0, 45, 0);
    this.addMesh("furnace-grate-d", "box", grateMat, 0, y + 0.09, 0, d * 0.94, 0.12, 0.32, 0, -45, 0);

    // Soft additive fire/heat billboard plume (replaces solid orange cylinder!)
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
    steamMat: pc.StandardMaterial
  ): void {
    // Two truss-braced overhead industrial bridge cranes spanning the pit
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

    // Perimeter industrial smokestacks & distant refinery silos beyond walls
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

    // Soft camera-facing billowing steam billboards around the 4 central platform flanks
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

  /**
   * Animates furnace hazard state, warning beacons, boost chevrons,
   * pickup pads, camera-facing soft steam & fire billboards, and distance LOD.
   */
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

    // Furnace visual sync (billboards face camera cleanly)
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

    // Travelling boost pad chevron pulse
    this.boostMat.emissiveIntensity = 1.15 + Math.sin(this.animTime * 6.5) * 0.35;
    for (let i = 0; i < this.boostChevrons.length; i++) {
      const strip = this.boostChevrons[i];
      if (!strip) continue;
      const wave = 0.85 + Math.sin(this.animTime * 9 - i * 0.9) * 0.15;
      strip.setLocalScale(4.95 * wave, 0.05, 0.75);
    }

    // Distance LOD culling on overhead props
    for (let i = 0; i < this.overheadProps.length; i++) {
      const prop = this.overheadProps[i];
      if (!prop) continue;
      const p = prop.getPosition();
      const dx = p.x - cameraPos.x;
      const dz = p.z - cameraPos.z;
      prop.enabled = dx * dx + dz * dz < 230 * 230;
    }

    // Gentle pickup ring bobbing
    const bob = Math.sin(this.animTime * 3.0) * 0.12;
    for (let i = 0; i < this.pickupRings.length; i++) {
      const ring = this.pickupRings[i];
      if (!ring) continue;
      const base = FOUNDRY_PIT_LAYOUT.pickupLocations[i];
      if (base) ring.setPosition(base.x, base.y + 0.36 + bob, base.z);
    }

    // Camera-facing soft steam billboards with distance culling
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
    for (const mat of this.materials) {
      mat.destroy();
    }
    for (const mesh of this.meshes) {
      mesh.destroy();
    }
    for (const tex of this.ownedTextures) {
      tex.destroy();
    }
    this.root.destroy();
  }
}
