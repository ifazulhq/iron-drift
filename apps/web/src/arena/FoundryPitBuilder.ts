import * as pc from "playcanvas";
import {
  COLOR_PALETTE,
  FOUNDRY_PIT_LAYOUT,
  getArenaConfig,
  type ArenaId,
  type DynamicArenaSnapshot,
  type FurnaceStatus
} from "@iron-drift/shared";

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

/**
 * Builds The Foundry Pit (140m x 140m octagonal industrial combat arena)
 * strictly from FOUNDRY_PIT_LAYOUT so visual geometry and physics stay 1:1.
 *
 * Uses shared PBR materials, simplified independent collision bounds,
 * pooled steam vent particles, and distance-based prop culling for mobile performance.
 */
export class FoundryPitBuilder {
  readonly root: pc.Entity;
  readonly primaryKeyLight: pc.LightComponent;
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly furnaceCoreMat: pc.StandardMaterial;
  private readonly furnacePlume: pc.Entity;
  private readonly furnaceLight: pc.LightComponent;
  private readonly beaconMat: pc.StandardMaterial;
  private readonly boostMat: pc.StandardMaterial;
  private readonly pickupRings: pc.Entity[] = [];
  private readonly boostChevrons: pc.Entity[] = [];
  private readonly movingBarrierMeshes: pc.Entity[] = [];
  private readonly hazardZoneMesh: pc.Entity;
  private readonly coreControlRing: pc.Entity;
  private readonly steamPuffs: SteamPuff[] = [];
  private readonly overheadProps: pc.Entity[] = [];
  private animTime = 0;
  private entityCount = 0;
  private readonly arenaId: ArenaId;

  constructor(private readonly app: pc.Application, arenaId: ArenaId = "foundry_pit") {
    this.arenaId = arenaId;
    const arenaCfg = getArenaConfig(arenaId);
    const pal = arenaCfg.palette;
    this.root = new pc.Entity("foundry-pit-root");
    this.app.root.addChild(this.root);

    // Shared PBR material palette driven by selected ArenaDefinition (reused across geometry)
    const floorMat = createMat(pal.floorHex, arenaId === "frostbite" ? 0.52 : 0.22, arenaId === "frostbite" ? 0.62 : 0.26);
    const laneMat = createMat(pal.wallHex, 0.28, 0.3);
    const steelMat = createMat(pal.wallHex, 0.78, 0.42);
    const ribMat = createMat("#343B42", 0.85, 0.52);
    const deckMat = createMat(pal.floorHex, 0.62, 0.36);
    const rampMat = createMat(pal.wallHex, 0.58, 0.3);
    const bunkerMat = createMat(pal.wallHex, 0.45, 0.28);
    const hazardMat = createMat(pal.accentHex, 0.3, 0.48, pal.accentHex, 0.48);
    const craneMat = createMat(pal.accentHex, 0.68, 0.35);
    const weaponPadMat = createMat(pal.accentHex, 0.2, 0.7, pal.accentHex, 1.0);
    const utilityPadMat = createMat(COLOR_PALETTE.secondary, 0.2, 0.7, COLOR_PALETTE.secondary, 1.0);
    const plumeMat = createMat(pal.hazardHex, 0.0, 0.8, pal.hazardHex, 3.6);
    const barrierMat = createMat("#3C444D", 0.82, 0.46, pal.accentHex, 0.55);
    const zoneMat = createMat(pal.hazardHex, 0.1, 0.6, pal.hazardHex, 2.2);
    zoneMat.opacity = 0.28;
    zoneMat.blendType = pc.BLEND_NORMAL;
    zoneMat.depthWrite = false;
    zoneMat.update();
    const coreRingMat = createMat(COLOR_PALETTE.secondary, 0.1, 0.8, COLOR_PALETTE.secondary, 2.4);
    coreRingMat.opacity = 0.35;
    coreRingMat.blendType = pc.BLEND_NORMAL;
    coreRingMat.depthWrite = false;
    coreRingMat.update();
    const steamMat = new pc.StandardMaterial();
    steamMat.diffuse = new pc.Color(0.75, 0.78, 0.82);
    steamMat.emissive = new pc.Color(0.18, 0.2, 0.22);
    steamMat.opacity = 0.22;
    steamMat.blendType = pc.BLEND_NORMAL;
    steamMat.depthWrite = false;
    steamMat.update();

    this.furnaceCoreMat = createMat("#2B0D05", 0.2, 0.4, pal.hazardHex, 0.45);
    this.beaconMat = createMat("#3A2A1A", 0.2, 0.7, pal.accentHex, 0.35);
    this.boostMat = createMat(COLOR_PALETTE.secondary, 0.15, 0.75, COLOR_PALETTE.secondary, 1.4);

    this.materials.push(
      floorMat,
      laneMat,
      steelMat,
      ribMat,
      deckMat,
      rampMat,
      bunkerMat,
      hazardMat,
      craneMat,
      weaponPadMat,
      utilityPadMat,
      plumeMat,
      barrierMat,
      zoneMat,
      coreRingMat,
      steamMat,
      this.furnaceCoreMat,
      this.beaconMat,
      this.boostMat
    );

    this.primaryKeyLight = this.setupLightingAndAtmosphere();
    this.buildFloor(floorMat, laneMat, hazardMat);
    this.buildPerimeterWalls(steelMat, ribMat, hazardMat);
    this.buildCentralPlatformAndRamps(deckMat, rampMat, steelMat, hazardMat);
    this.buildBunkers(bunkerMat, ribMat, hazardMat);
    this.buildBoostPads(ribMat);
    const { plume, light } = this.buildFurnaceHazard(ribMat, plumeMat);
    this.furnacePlume = plume;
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
    parent: pc.Entity = this.root
  ): pc.Entity {
    const e = new pc.Entity(name);
    e.addComponent("render", { type, material });
    e.setPosition(px, py, pz);
    e.setLocalScale(sx, sy, sz);
    if (rx !== 0 || ry !== 0 || rz !== 0) {
      e.setEulerAngles(rx, ry, rz);
    }
    parent.addChild(e);
    this.entityCount++;
    return e;
  }

  private setupLightingAndAtmosphere(): pc.LightComponent {
    const pal = getArenaConfig(this.arenaId).palette;
    const fogColor = new pc.Color().fromString(pal.skyHex);
    // Cinematic industrial steel contrast with subtle arena-tuned bounce
    this.app.scene.ambientLight =
      this.arenaId === "frostbite"
        ? new pc.Color(0.32, 0.4, 0.48)
        : this.arenaId === "dust_devil"
          ? new pc.Color(0.36, 0.28, 0.22)
          : this.arenaId === "neon_district"
            ? new pc.Color(0.2, 0.2, 0.34)
            : new pc.Color(0.24, 0.26, 0.3);
    this.app.scene.fog.type = pc.FOG_EXP2;
    this.app.scene.fog.color.copy(fogColor);
    this.app.scene.fog.density = this.arenaId === "dust_devil" ? 0.0064 : 0.0048;

    const keyLight = new pc.Entity("foundry-key-light");
    keyLight.addComponent("light", {
      type: "directional",
      color: new pc.Color(1.0, 0.84, 0.66),
      intensity: 1.75,
      castShadows: false
    });
    keyLight.setEulerAngles(52, 34, 0);
    this.root.addChild(keyLight);

    const coolRim = new pc.Entity("foundry-rim-light");
    coolRim.addComponent("light", {
      type: "directional",
      color: new pc.Color().fromString(COLOR_PALETTE.secondary),
      intensity: 0.65,
      castShadows: false
    });
    coolRim.setEulerAngles(28, -148, 0);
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
    const size = FOUNDRY_PIT_LAYOUT.apothem * 2 + 18;
    // Main concrete pit floor
    this.addMesh("floor-main", "plane", floorMat, 0, 0, 0, size, 1, size);

    // Subtle concentric octagon / lane markings for high-speed spatial cues
    this.addMesh("lane-ring-inner", "torus", laneMat, 0, 0.02, 0, 38, 0.08, 38);
    this.addMesh("lane-ring-outer", "torus", hazardMat, 0, 0.02, 0, 56, 0.06, 56);

    // Cross axis industrial track strips leading to the 4 ramps
    this.addMesh("track-ns", "plane", laneMat, 0, 0.015, 0, 11.2, 1, 138);
    this.addMesh("track-ew", "plane", laneMat, 0, 0.015, 0, 138, 1, 11.2);
  }

  private buildPerimeterWalls(
    steelMat: pc.StandardMaterial,
    ribMat: pc.StandardMaterial,
    hazardMat: pc.StandardMaterial
  ): void {
    const thick = 3.2;

    for (const wall of FOUNDRY_PIT_LAYOUT.walls) {
      // Main wall face sits slightly behind inner collision plane so inner face is exact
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
        0
      );

      // Upper glowing industrial rim rail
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

      // Slanted steel buttress ribs along each wall for authentic industrial silhouette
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

    // Solid central raised steel platform
    this.addMesh("central-platform", "box", deckMat, 0, pH * 0.5, 0, size, pH, size);

    // Caution corner edge trim around raised faces
    for (const curb of FOUNDRY_PIT_LAYOUT.platformRetainingWalls) {
      const sx = curb.maxX - curb.minX;
      const sz = curb.maxZ - curb.minZ;
      const cx = (curb.minX + curb.maxX) * 0.5;
      const cz = (curb.minZ + curb.maxZ) * 0.5;
      this.addMesh(`${curb.id}-trim`, "box", hazardMat, cx, pH + 0.04, cz, sx, 0.08, sz);
    }

    // 4 smooth sloped ramps connecting ground (0m) to central platform (2.5m)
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
      const rz = 0;
      if (r.axis === "north") {
        // Rises going +Z (south toward center)
        rx = pitchDeg;
      } else if (r.axis === "south") {
        // Rises going -Z (north toward center)
        rx = -pitchDeg;
      } else if (r.axis === "west") {
        // Rises going +X (east toward center)
        ry = 90;
        rx = pitchDeg;
      } else {
        // East: rises going -X (west toward center)
        ry = -90;
        rx = pitchDeg;
      }

      // Ramp slab slightly recessed vertically so top surface aligns with y = 0 -> 2.5m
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
        rz
      );

      // Side curb rails along ramp edge for clear driving readability
      if (r.axis === "north" || r.axis === "south") {
        this.addMesh(`${r.id}-rail-l`, "box", steelMat, cx - width * 0.5, pH * 0.5 + 0.15, cz, 0.4, 0.65, slopeLen, rx, 0, 0);
        this.addMesh(`${r.id}-rail-r`, "box", steelMat, cx + width * 0.5, pH * 0.5 + 0.15, cz, 0.4, 0.65, slopeLen, rx, 0, 0);
      } else {
        this.addMesh(`${r.id}-rail-l`, "box", steelMat, cx, pH * 0.5 + 0.15, cz - width * 0.5, 0.4, 0.65, slopeLen, rx, ry, 0);
        this.addMesh(`${r.id}-rail-r`, "box", steelMat, cx, pH * 0.5 + 0.15, cz + width * 0.5, 0.4, 0.65, slopeLen, rx, ry, 0);
      }
    }

    // Four corner warning beacon towers framing the central deck
    const cornerPos: ReadonlyArray<[number, number]> = [
      [-pHalf + 1.2, -pHalf + 1.2],
      [pHalf - 1.2, -pHalf + 1.2],
      [-pHalf + 1.2, pHalf - 1.2],
      [pHalf - 1.2, pHalf - 1.2]
    ];
    for (let i = 0; i < cornerPos.length; i++) {
      const cp = cornerPos[i];
      if (!cp) continue;
      this.addMesh(`beacon-post-${i}`, "cylinder", steelMat, cp[0], pH + 1.8, cp[1], 0.5, 3.6, 0.5);
      this.addMesh(`beacon-bulb-${i}`, "sphere", this.beaconMat, cp[0], pH + 3.85, cp[1], 0.9, 0.9, 0.9);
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
      this.addMesh(`${obs.id}-cap`, "box", ribMat, cx, obs.maxY + 0.16, cz, sx + 0.35, 0.32, sz + 0.35);
      this.addMesh(`${obs.id}-stripe`, "box", hazardMat, cx, 1.15, cz, sx + 0.12, 0.28, sz + 0.12);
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
        pad.halfLength * 2 + 0.5
      );

      // Animated illuminated chevron strips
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
          0.75
        );
        this.boostChevrons.push(strip);
      }
    }
  }

  private buildFurnaceHazard(
    ribMat: pc.StandardMaterial,
    plumeMat: pc.StandardMaterial
  ): { plume: pc.Entity; light: pc.LightComponent } {
    const y = FOUNDRY_PIT_LAYOUT.furnaceCenterY;
    const d = FOUNDRY_PIT_LAYOUT.furnaceRadius * 2;

    // Glowing furnace core plate embedded in central deck
    this.addMesh("furnace-core", "cylinder", this.furnaceCoreMat, 0, y + 0.03, 0, d, 0.08, d);
    // Steel containment ring
    this.addMesh("furnace-rim", "torus", ribMat, 0, y + 0.14, 0, d * 0.51, 0.42, d * 0.51);

    // Industrial cross grates over the furnace pit
    this.addMesh("furnace-grate-a", "box", ribMat, 0, y + 0.08, 0, d, 0.1, 0.42);
    this.addMesh("furnace-grate-b", "box", ribMat, 0, y + 0.08, 0, 0.42, 0.1, d);
    this.addMesh("furnace-grate-c", "box", ribMat, 0, y + 0.08, 0, d * 0.94, 0.1, 0.3, 0, 45, 0);
    this.addMesh("furnace-grate-d", "box", ribMat, 0, y + 0.08, 0, d * 0.94, 0.1, 0.3, 0, -45, 0);

    // Erupting molten plume (hidden while IDLE/WARNING)
    const plume = this.addMesh("furnace-plume", "cylinder", plumeMat, 0, y + 5.5, 0, d * 0.86, 11, d * 0.86);
    plume.enabled = false;

    const lightEntity = new pc.Entity("furnace-light");
    lightEntity.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.38, 0.08),
      intensity: 1.5,
      range: 28,
      castShadows: false
    });
    lightEntity.setPosition(0, y + 3.2, 0);
    this.root.addChild(lightEntity);
    this.entityCount++;

    const light = lightEntity.light;
    if (!light) {
      throw new Error("Failed to attach furnace point light");
    }

    return { plume, light };
  }

  private buildPickupPads(
    weaponPadMat: pc.StandardMaterial,
    utilityPadMat: pc.StandardMaterial
  ): void {
    for (const p of FOUNDRY_PIT_LAYOUT.pickupLocations) {
      const mat = p.slotType === "weapon" ? weaponPadMat : utilityPadMat;
      const ring = this.addMesh(
        p.id,
        "torus",
        mat,
        p.x,
        p.y + 0.25,
        p.z,
        1.55,
        0.22,
        1.55
      );
      this.pickupRings.push(ring);
    }
  }

  private buildIndustrialProps(
    craneMat: pc.StandardMaterial,
    ribMat: pc.StandardMaterial,
    steamMat: pc.StandardMaterial
  ): void {
    // Two massive overhead industrial bridge cranes spanning the pit (LOD-toggled if far)
    const craneZPositions = [-22, 22];
    for (let i = 0; i < craneZPositions.length; i++) {
      const z = craneZPositions[i] ?? 0;
      const girder = this.addMesh(`crane-girder-${i}`, "box", craneMat, 0, 20.5, z, 138, 1.8, 2.2);
      const trolley = this.addMesh(`crane-trolley-${i}`, "box", ribMat, i === 0 ? -18 : 20, 18.8, z, 4.4, 2.0, 3.6);
      this.overheadProps.push(girder, trolley);
    }

    // Perimeter industrial smokestacks beyond the walls
    const stackCoords: ReadonlyArray<[number, number]> = [
      [-60, -60],
      [60, -60],
      [-60, 60],
      [60, 60]
    ];
    for (let i = 0; i < stackCoords.length; i++) {
      const sc = stackCoords[i];
      if (!sc) continue;
      const stack = this.addMesh(`vent-stack-${i}`, "cylinder", ribMat, sc[0], 14, sc[1], 5.2, 28, 5.2);
      this.overheadProps.push(stack);
    }

    // Pooled rising steam vent plumes around the 4 central platform flanks
    const ventOrigins: ReadonlyArray<[number, number, number]> = [
      [-18, 0.5, -18],
      [18, 0.5, -18],
      [-18, 0.5, 18],
      [18, 0.5, 18]
    ];

    for (let v = 0; v < ventOrigins.length; v++) {
      const orig = ventOrigins[v];
      if (!orig) continue;
      for (let p = 0; p < 5; p++) {
        const entity = this.addMesh(
          `steam-${v}-${p}`,
          "sphere",
          steamMat,
          orig[0],
          orig[1],
          orig[2],
          1.2,
          1.2,
          1.2
        );
        this.steamPuffs.push({
          entity,
          originX: orig[0],
          originY: orig[1],
          originZ: orig[2],
          phase: (p / 5) + v * 0.17,
          speed: 0.34 + (p % 3) * 0.06
        });
      }
    }
  }

  /**
   * Animates furnace hazard state, warning beacons, boost chevrons,
   * pickup pads, pooled steam plumes, and simple distance-based LOD culling.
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

    // Furnace visual sync
    if (furnace.phase === "ACTIVE") {
      const flicker = 0.88 + Math.sin(this.animTime * 26) * 0.18;
      this.furnaceCoreMat.emissiveIntensity = 3.2 * flicker;
      this.furnacePlume.enabled = true;
      this.furnacePlume.setLocalScale(
        FOUNDRY_PIT_LAYOUT.furnaceRadius * 1.72 * (0.94 + Math.sin(this.animTime * 19) * 0.08),
        10.5 * flicker,
        FOUNDRY_PIT_LAYOUT.furnaceRadius * 1.72 * (0.94 + Math.cos(this.animTime * 21) * 0.08)
      );
      this.furnaceLight.intensity = 5.2 * flicker;
      this.furnaceLight.color.set(1.0, 0.25, 0.05);
      this.beaconMat.emissive.set(1.0, 0.14, 0.08);
      this.beaconMat.emissiveIntensity = 3.0;
    } else if (furnace.phase === "WARNING") {
      const blink = Math.sin(this.animTime * 14) > 0 ? 1 : 0.2;
      this.furnaceCoreMat.emissiveIntensity = 0.9 + furnace.intensity * 1.6 * blink;
      this.furnacePlume.enabled = false;
      this.furnaceLight.intensity = 1.6 + 2.4 * blink;
      this.furnaceLight.color.set(1.0, 0.48, 0.08);
      this.beaconMat.emissive.set(1.0, 0.52, 0.08);
      this.beaconMat.emissiveIntensity = 0.4 + 2.8 * blink;
    } else {
      const idleBreath = 0.32 + Math.sin(this.animTime * 1.8) * 0.08;
      this.furnaceCoreMat.emissiveIntensity = idleBreath;
      this.furnacePlume.enabled = false;
      this.furnaceLight.intensity = 0.95;
      this.furnaceLight.color.set(0.95, 0.38, 0.1);
      this.beaconMat.emissive.set(0.91, 0.46, 0.2);
      this.beaconMat.emissiveIntensity = 0.2;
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
      prop.enabled = dx * dx + dz * dz < 210 * 210;
    }

    // Gentle pickup ring bobbing
    const bob = Math.sin(this.animTime * 3.0) * 0.12;
    for (let i = 0; i < this.pickupRings.length; i++) {
      const ring = this.pickupRings[i];
      if (!ring) continue;
      const base = FOUNDRY_PIT_LAYOUT.pickupLocations[i];
      if (base) ring.setPosition(base.x, base.y + 0.38 + bob, base.z);
    }

    // Animated pooled steam vent puffs with simple distance culling (LOD)
    for (let i = 0; i < this.steamPuffs.length; i++) {
      const puff = this.steamPuffs[i];
      if (!puff) continue;
      const dx = puff.originX - cameraPos.x;
      const dz = puff.originZ - cameraPos.z;
      const visible = dx * dx + dz * dz < 115 * 115;
      puff.entity.enabled = visible;
      if (!visible) continue;

      puff.phase = (puff.phase + dt * puff.speed) % 1;
      const height = puff.phase * 7.5;
      const scale = 0.9 + puff.phase * 2.4;
      puff.entity.setPosition(
        puff.originX + Math.sin(this.animTime * 1.4 + i) * puff.phase * 0.9,
        puff.originY + height,
        puff.originZ
      );
      puff.entity.setLocalScale(scale, scale, scale);
    }
  }

  destroy(): void {
    for (const mat of this.materials) {
      mat.destroy();
    }
    this.root.destroy();
  }
}
