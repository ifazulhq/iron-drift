import * as pc from "playcanvas";
import { FOUNDRY_PIT_LAYOUT, type ArenaId } from "@iron-drift/shared";
import { createSeededRng, hashVisualSeed } from "../rendering/VisualFeatures";

const RAD_TO_DEG = 180 / Math.PI;

export interface InstancingStats {
  readonly totalInstances: number;
  readonly drawCalls: number;
  readonly groups: Readonly<Record<string, number>>;
}

interface InstanceTransform {
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
}

class InstancedGroupCollector {
  private readonly items: InstanceTransform[] = [];

  constructor(
    readonly name: string,
    readonly mesh: pc.Mesh,
    readonly material: pc.StandardMaterial,
    readonly castShadows = false,
    readonly receiveShadows = true
  ) {}

  add(
    px: number,
    py: number,
    pz: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0
  ): void {
    this.items.push({ px, py, pz, rx, ry, rz, sx, sy, sz });
  }

  get count(): number {
    return this.items.length;
  }

  build(
    device: pc.GraphicsDevice,
    parent: pc.Entity
  ): { entity: pc.Entity; vertexBuffer: pc.VertexBuffer } | null {
    const count = this.items.length;
    if (count === 0) return null;

    const data = new Float32Array(count * 16);
    const pos = new pc.Vec3();
    const rot = new pc.Quat();
    const scale = new pc.Vec3();
    const mat = new pc.Mat4();

    for (let i = 0; i < count; i++) {
      const it = this.items[i]!;
      pos.set(it.px, it.py, it.pz);
      rot.setFromEulerAngles(it.rx, it.ry, it.rz);
      scale.set(it.sx, it.sy, it.sz);
      mat.setTRS(pos, rot, scale);
      data.set(mat.data, i * 16);
    }

    const fmt = pc.VertexFormat.getDefaultInstancingFormat(device);
    const vertexBuffer = new pc.VertexBuffer(device, fmt, count, {
      usage: pc.BUFFER_STATIC,
      data
    });

    const mi = new pc.MeshInstance(this.mesh, this.material);
    mi.setInstancing(vertexBuffer);
    // Keep wide-spread instanced batches visible regardless of whether (0,0,0) is in frustum
    mi.cull = false;
    mi.castShadow = this.castShadows;
    mi.receiveShadow = this.receiveShadows;

    const entity = new pc.Entity(`inst-${this.name}`);
    entity.addComponent("render", {
      meshInstances: [mi],
      castShadows: this.castShadows,
      receiveShadows: this.receiveShadows
    });
    parent.addChild(entity);
    return { entity, vertexBuffer };
  }
}

function makeInstMat(
  hex: string,
  metalness: number,
  gloss: number,
  emissiveHex?: string,
  emissiveIntensity = 0
): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(hex);
  mat.metalness = metalness;
  mat.gloss = gloss;
  mat.useMetalness = true;
  if (emissiveHex && emissiveIntensity > 0) {
    mat.emissive = new pc.Color().fromString(emissiveHex);
    mat.emissiveIntensity = emissiveIntensity;
  }
  mat.update();
  return mat;
}

/**
 * Pure deterministic layout summary usable in unit tests (no WebGL context required).
 */
export function computeArenaInstanceBudget(arenaId: ArenaId): {
  total: number;
  byCategory: Record<string, number>;
} {
  const wallCount = FOUNDRY_PIT_LAYOUT.walls.length; // 8
  const pilasters = wallCount * 10; // 80
  const catwalkPosts = wallCount * 10; // 80
  const catwalkRails = wallCount * 2; // 16
  const conduits = wallCount * 6; // 48
  const bollards = wallCount * 4; // 32

  if (arenaId === "neon_district") {
    return {
      total: pilasters + catwalkPosts + catwalkRails + conduits + bollards + 360 + 64 + 96 + 48 + 44,
      byCategory: {
        perimeterPilasters: pilasters,
        catwalksAndPipes: catwalkPosts + catwalkRails + conduits,
        bollards,
        litAndDarkWindows: 360,
        streetLamps: 64,
        acAndCanopies: 96,
        midRingBlocks: 48,
        farSkylineSilhouettes: 44
      }
    };
  }
  if (arenaId === "dust_devil") {
    return {
      total: pilasters + catwalkPosts + catwalkRails + conduits + bollards + 96 + 112 + 44 + 40,
      byCategory: {
        cliffButtresses: pilasters,
        quarryFencingAndPipes: catwalkPosts + catwalkRails + conduits,
        bollards,
        outerRockRubble: 96,
        scrubAndTimber: 112,
        midRingDerricksAndSilos: 44,
        farMesaSilhouettes: 40
      }
    };
  }
  if (arenaId === "frostbite") {
    return {
      total: pilasters + catwalkPosts + catwalkRails + conduits + bollards + 160 + 88 + 48 + 56,
      byCategory: {
        snowShedRibs: pilasters,
        cryoPipingAndRacks: catwalkPosts + catwalkRails + conduits,
        beaconPoles: bollards,
        overhangIcicles: 160,
        outerSnowPines: 88,
        midRingDepotTanks: 48,
        farAlpineRidges: 56
      }
    };
  }
  return {
    total: pilasters + catwalkPosts + catwalkRails + conduits + bollards + 96 + 64 + 52 + 36,
    byCategory: {
      steelPilasters: pilasters,
      catwalkAndConduits: catwalkPosts + catwalkRails + conduits,
      warningBollards: bollards,
      roofTrussesAndBraces: 96,
      floodlightBrackets: 64,
      midRingContainersAndTanks: 52,
      farFoundrySilhouettes: 36
    }
  };
}

/**
 * LEVEL 1 — GPU-Instanced Biome & Industrial Architecture.
 * Packs hundreds of seeded, grounded structural details (3 depth layers:
 * hero perimeter walls, mid-ring yard structures, distant horizon silhouettes)
 * into a handful of single-draw-call instanced MeshInstances.
 * Zero collision changes; strictly outside drivable lanes and camera sightlines.
 */
export class InstancedArenaArchitecture {
  readonly root: pc.Entity;
  private readonly meshes: pc.Mesh[] = [];
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly accentMatRef: pc.StandardMaterial;
  private readonly accentAltMatRef: pc.StandardMaterial;
  private readonly baseAccentIntensity: number;
  private readonly baseAltIntensity: number;
  private readonly isNeonArena: boolean;
  private readonly vertexBuffers: pc.VertexBuffer[] = [];
  private readonly _stats: InstancingStats;

  constructor(
    app: pc.Application,
    parent: pc.Entity,
    arenaId: ArenaId,
    initialEnabled = true
  ) {
    const dev = app.graphicsDevice;
    this.root = new pc.Entity(`instanced-arch-${arenaId}`);
    this.root.enabled = initialEnabled;
    parent.addChild(this.root);

    const rng = createSeededRng(hashVisualSeed(`level1-${arenaId}`));

    // Shared low-poly base meshes (1 vertex/index buffer each, instanced hundreds of times)
    const boxMesh = pc.createBox(dev, { halfExtents: new pc.Vec3(0.5, 0.5, 0.5) });
    const cylMesh = pc.createCylinder(dev, { radius: 0.5, height: 1.0, capSegments: 10 });
    const coneMesh = pc.createCone(dev, { baseRadius: 0.5, peakRadius: 0.02, height: 1.0, capSegments: 10 });
    this.meshes.push(boxMesh, cylMesh, coneMesh);

    const steelDarkHex =
      arenaId === "dust_devil"
        ? "#4F3B2E"
        : arenaId === "frostbite"
          ? "#384B59"
          : arenaId === "neon_district"
            ? "#1E2534"
            : "#252B31";
    const steelMidHex =
      arenaId === "dust_devil"
        ? "#7A523B"
        : arenaId === "frostbite"
          ? "#728A9B"
          : arenaId === "neon_district"
            ? "#2E3647"
            : "#434C56";
    const accentHex =
      arenaId === "dust_devil"
        ? "#C88A38"
        : arenaId === "frostbite"
          ? "#6CE0FF"
          : arenaId === "neon_district"
            ? "#39B9D8"
            : "#E87532";
    const accentAltHex =
      arenaId === "neon_district"
        ? "#FF4FD8"
        : arenaId === "frostbite"
          ? "#D8EEFF"
          : arenaId === "dust_devil"
            ? "#9B5A3A"
            : "#B85C2A";
    const farHex =
      arenaId === "dust_devil"
        ? "#84573D"
        : arenaId === "frostbite"
          ? "#B4C9DA"
          : arenaId === "neon_district"
            ? "#141A28"
            : "#23282F";

    const steelDarkMat = makeInstMat(steelDarkHex, arenaId === "dust_devil" ? 0.15 : 0.72, 0.42);
    const steelMidMat = makeInstMat(steelMidHex, arenaId === "dust_devil" ? 0.08 : 0.55, 0.36);
    const accentMat = makeInstMat(
      accentHex,
      0.2,
      0.68,
      accentHex,
      arenaId === "neon_district" ? 1.55 : arenaId === "frostbite" ? 0.85 : 0.42
    );
    const accentAltMat = makeInstMat(
      accentAltHex,
      arenaId === "neon_district" ? 0.15 : 0.28,
      arenaId === "neon_district" ? 0.72 : 0.35,
      arenaId === "neon_district" ? accentAltHex : undefined,
      arenaId === "neon_district" ? 1.25 : 0
    );
    const farSilhouetteMat = makeInstMat(farHex, arenaId === "neon_district" ? 0.35 : 0.05, 0.22);

    this.materials.push(steelDarkMat, steelMidMat, accentMat, accentAltMat, farSilhouetteMat);
    this.accentMatRef = accentMat;
    this.accentAltMatRef = accentAltMat;
    this.isNeonArena = arenaId === "neon_district";
    this.baseAccentIntensity =
      arenaId === "neon_district" ? 1.55 : arenaId === "frostbite" ? 0.85 : 0.42;
    this.baseAltIntensity = arenaId === "neon_district" ? 1.25 : 0;

    const gDarkBox = new InstancedGroupCollector("struct-dark-box", boxMesh, steelDarkMat, false, true);
    const gMidBox = new InstancedGroupCollector("struct-mid-box", boxMesh, steelMidMat, false, true);
    const gDarkCyl = new InstancedGroupCollector("struct-dark-cyl", cylMesh, steelDarkMat, false, true);
    const gAccentBox = new InstancedGroupCollector("accent-box", boxMesh, accentMat, false, false);
    const gAltBox = new InstancedGroupCollector("accent-alt-box", boxMesh, accentAltMat, false, false);
    const gAltCone = new InstancedGroupCollector("accent-alt-cone", coneMesh, accentAltMat, false, true);
    const gFarBox = new InstancedGroupCollector("far-silhouette-box", boxMesh, farSilhouetteMat, false, false);
    const gFarCone = new InstancedGroupCollector("far-silhouette-cone", coneMesh, farSilhouetteMat, false, false);

    // ----- LAYER 1: Hero Perimeter Wall Framing, Catwalks, Conduits & Apron -----
    const walls = FOUNDRY_PIT_LAYOUT.walls;
    for (let wi = 0; wi < walls.length; wi++) {
      const w = walls[wi]!;
      const yawDeg = Math.atan2(w.nx, w.nz) * RAD_TO_DEG;
      const tx = -w.nz;
      const tz = w.nx;

      // 10 evenly spaced structural I-beam pilasters / cliff buttresses / snow-shed ribs per wall
      for (let k = 0; k < 10; k++) {
        const s = -w.length * 0.46 + (k / 9) * w.length * 0.92;
        const px = w.centerX + tx * s;
        const pz = w.centerZ + tz * s;
        const hJitter = arenaId === "dust_devil" ? 0.92 + rng() * 0.28 : 1.0;

        if (arenaId === "dust_devil") {
          // Stepped natural sandstone buttress clinging outside perimeter wall
          gMidBox.add(
            px + w.nx * 0.9,
            w.height * 0.52 * hJitter,
            pz + w.nz * 0.9,
            2.6 + rng() * 1.4,
            w.height * 1.08 * hJitter,
            1.8 + rng() * 0.9,
            0,
            yawDeg + (rng() - 0.5) * 14,
            0
          );
        } else {
          // Architectural vertical steel pilaster right along outer wall face
          gDarkBox.add(
            px + w.nx * 0.12,
            w.height * 0.5 + 0.35,
            pz + w.nz * 0.12,
            0.72,
            w.height + 0.9,
            0.95,
            0,
            yawDeg,
            0
          );
        }

        // Upper catwalk stanchion post (above wall height, zero ground footprint!)
        const postH = arenaId === "neon_district" ? 2.6 : 1.8;
        gDarkBox.add(
          px + w.nx * 0.65,
          w.height + postH * 0.5,
          pz + w.nz * 0.65,
          0.22,
          postH,
          0.22,
          0,
          yawDeg,
          0
        );

        // Hanging overhang icicles (Frostbite) or roof truss gussets (Foundry)
        if (arenaId === "frostbite") {
          for (let ic = 0; ic < 2; ic++) {
            const icS = s + (ic === 0 ? -1.4 : 1.4);
            const ih = 0.8 + rng() * 1.1;
            gAltCone.add(
              w.centerX + tx * icS - w.nx * 0.22,
              w.height - ih * 0.5 - 0.08,
              w.centerZ + tz * icS - w.nz * 0.22,
              0.24 + rng() * 0.12,
              ih,
              0.24 + rng() * 0.12,
              180,
              yawDeg,
              0
            );
          }
        } else if (arenaId === "foundry_pit") {
          // Cantilevered industrial roof overhang bracket above wall
          gMidBox.add(
            px + w.nx * 0.4,
            w.height + 1.55,
            pz + w.nz * 0.4,
            0.48,
            0.42,
            3.2,
            -18,
            yawDeg,
            0
          );
        }
      }

      // 2 horizontal upper catwalk ledger rails spanning each wall face
      gMidBox.add(w.centerX + w.nx * 0.55, w.height + 0.15, w.centerZ + w.nz * 0.55, w.length, 0.34, 1.35, 0, yawDeg, 0);
      gDarkBox.add(w.centerX + w.nx * 0.72, w.height + 1.35, w.centerZ + w.nz * 0.72, w.length, 0.14, 0.18, 0, yawDeg, 0);

      // 6 vertical conduit pipes / insulated cryo lines running down each outer wall
      for (let p = 0; p < 6; p++) {
        const ps = -w.length * 0.4 + (p / 5) * w.length * 0.8;
        const px = w.centerX + tx * ps + w.nx * 0.35;
        const pz = w.centerZ + tz * ps + w.nz * 0.35;
        gDarkCyl.add(px, w.height * 0.5, pz, 0.32, w.height + 1.2, 0.32, 0, 0, 0);
      }

      // 4 perimeter beacon bollards / streetlamp masts strictly behind/flush on wall top (r >= 70.6m)
      for (let b = 0; b < 4; b++) {
        const bs = -w.length * 0.36 + (b / 3) * w.length * 0.72;
        const bx = w.centerX + tx * bs + w.nx * 1.1;
        const bz = w.centerZ + tz * bs + w.nz * 1.1;
        const mastH = arenaId === "neon_district" ? 6.8 : 4.2;
        gDarkCyl.add(bx, w.height + mastH * 0.5, bz, 0.24, mastH, 0.24, 0, 0, 0);
        // Glowing luminaire head perched atop mast
        gAccentBox.add(
          bx - w.nx * 0.65,
          w.height + mastH + 0.1,
          bz - w.nz * 0.65,
          1.35,
          0.22,
          0.42,
          0,
          yawDeg,
          0
        );
      }
    }

    // ----- LAYER 2: Biome-Specific Mid-Ring Structures (r = 76m..112m) -----
    if (arenaId === "neon_district") {
      // Mid-ring megablocks + ~50% lit/unlit window grids for crisp night realism
      const blockCount = 14;
      for (let i = 0; i < blockCount; i++) {
        const ang = (i / blockCount) * Math.PI * 2 + 0.12;
        const rad = 88 + rng() * 24;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad;
        const bw = 11 + rng() * 9;
        const bd = 11 + rng() * 9;
        const bh = 28 + rng() * 44;
        const yawDeg = (-ang * RAD_TO_DEG) + 90;
        gDarkBox.add(bx, bh * 0.5, bz, bw, bh, bd, 0, yawDeg, 0);

        // AC condenser boxes along lower roof parapet
        gMidBox.add(bx, bh + 0.9, bz, bw * 0.35, 1.8, bd * 0.35, 0, yawDeg, 0);

        // Scattered lit vs dark window bands facing the arena (~50% left dark!)
        const inX = -Math.cos(ang);
        const inZ = -Math.sin(ang);
        const tx = -inZ;
        const tz = inX;
        const rows = 8;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < 3; col++) {
            if (rng() > 0.46) continue; // Leave ~54% of windows dark!
            const wy = 10 + row * ((bh - 14) / rows);
            const ws = (col - 1) * (bw * 0.28);
            const wx = bx + inX * (bd * 0.51) + tx * ws;
            const wz = bz + inZ * (bd * 0.51) + tz * ws;
            const target = rng() > 0.4 ? gAccentBox : gAltBox;
            target.add(wx, wy, wz, bw * 0.2, 1.35, 0.22, 0, yawDeg, 0);
          }
        }
      }
    } else if (arenaId === "dust_devil") {
      // Mid-ring quarry rock rubble, weathered timber/pipe trestles & scrub silhouettes
      for (let i = 0; i < 96; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = 75 + rng() * 26;
        const sc = 1.6 + rng() * 3.4;
        gMidBox.add(
          Math.cos(ang) * rad,
          sc * 0.35,
          Math.sin(ang) * rad,
          sc * (0.9 + rng() * 0.7),
          sc * (0.6 + rng() * 0.65),
          sc * (0.8 + rng() * 0.7),
          (rng() - 0.5) * 18,
          rng() * 360,
          (rng() - 0.5) * 18
        );
      }
      // Rusting quarry conveyor towers & silos
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + 0.18;
        const rad = 88 + rng() * 18;
        const h = 14 + rng() * 18;
        gDarkCyl.add(Math.cos(ang) * rad, h * 0.5, Math.sin(ang) * rad, 3.2 + rng() * 2.5, h, 3.2 + rng() * 2.5);
        gAltBox.add(Math.cos(ang) * rad, h + 1.2, Math.sin(ang) * rad, 6.2, 1.4, 2.2, 0, ang * RAD_TO_DEG, 0);
      }
    } else if (arenaId === "frostbite") {
      // Mid-ring snow-covered pine tree silhouettes & cryo fuel tanks
      for (let i = 0; i < 88; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = 78 + rng() * 32;
        const tx = Math.cos(ang) * rad;
        const tz = Math.sin(ang) * rad;
        const h = 7 + rng() * 10;
        gDarkCyl.add(tx, 1.8, tz, 0.7, 3.6, 0.7);
        gFarCone.add(tx, 3.2 + h * 0.45, tz, 3.8 + rng() * 2.0, h, 3.8 + rng() * 2.0, 0, rng() * 360, 0);
      }
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const rad = 92 + rng() * 14;
        const th = 10 + rng() * 8;
        gMidBox.add(Math.cos(ang) * rad, th * 0.5, Math.sin(ang) * rad, 7.5, th, 4.8, 0, (-ang * RAD_TO_DEG), 0);
      }
    } else {
      // Foundry Pit mid-ring stacked shipping containers, hopper bins & storage tanks
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const rad = 82 + rng() * 22;
        const tiers = 1 + Math.floor(rng() * 3);
        const yawDeg = (-ang * RAD_TO_DEG) + 90 + (rng() - 0.5) * 18;
        for (let t = 0; t < tiers; t++) {
          const target = (i + t) % 3 === 0 ? gAltBox : gMidBox;
          target.add(Math.cos(ang) * rad, 1.45 + t * 2.9, Math.sin(ang) * rad, 9.5, 2.8, 3.2, 0, yawDeg, 0);
        }
      }
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + 0.14;
        const rad = 98 + rng() * 16;
        const h = 16 + rng() * 18;
        gDarkCyl.add(Math.cos(ang) * rad, h * 0.5, Math.sin(ang) * rad, 6.0 + rng() * 3.5, h, 6.0 + rng() * 3.5);
      }
    }

    // ----- LAYER 3: Distant Atmospheric Horizon Silhouettes (r = 128m..215m) -----
    const farCount = arenaId === "frostbite" ? 42 : arenaId === "neon_district" ? 36 : 30;
    for (let i = 0; i < farCount; i++) {
      const ang = (i / farCount) * Math.PI * 2 + (rng() - 0.5) * 0.1;
      const rad = 132 + rng() * 78;
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      if (arenaId === "frostbite") {
        const ph = 42 + rng() * 58;
        const pr = 34 + rng() * 38;
        gFarCone.add(fx, ph * 0.42, fz, pr, ph, pr, 0, rng() * 360, 0);
      } else if (arenaId === "dust_devil") {
        const mh = 22 + rng() * 36;
        const mw = 28 + rng() * 44;
        gFarBox.add(fx, mh * 0.42, fz, mw, mh, 18 + rng() * 24, 0, (-ang * RAD_TO_DEG) + 90, 0);
      } else {
        const bh = arenaId === "neon_district" ? 48 + rng() * 88 : 24 + rng() * 42;
        const bw = 16 + rng() * 24;
        gFarBox.add(fx, bh * 0.46, fz, bw, bh, 16 + rng() * 20, 0, (-ang * RAD_TO_DEG) + 90, 0);
      }
    }

    const collectors = [gDarkBox, gMidBox, gDarkCyl, gAccentBox, gAltBox, gAltCone, gFarBox, gFarCone];
    let totalInstances = 0;
    let drawCalls = 0;
    const groups: Record<string, number> = {};

    for (const c of collectors) {
      const built = c.build(dev, this.root);
      if (built) {
        this.vertexBuffers.push(built.vertexBuffer);
        totalInstances += c.count;
        drawCalls += 1;
        groups[c.name] = c.count;
      }
    }

    this._stats = { totalInstances, drawCalls, groups };
    console.debug(
      `[InstancedArch:${arenaId}] ${totalInstances} instances packed into ${drawCalls} GPU draw calls.`
    );
  }

  get stats(): InstancingStats {
    return this._stats;
  }

  setEnabled(enabled: boolean): void {
    this.root.enabled = enabled;
  }

  setBloomEmissiveEnabled(enabled: boolean): void {
    this.accentMatRef.emissiveIntensity = enabled
      ? this.isNeonArena
        ? 4.4
        : 2.3
      : this.baseAccentIntensity;
    this.accentMatRef.update();
    if (this.isNeonArena) {
      this.accentAltMatRef.emissiveIntensity = enabled ? 3.8 : this.baseAltIntensity;
      this.accentAltMatRef.update();
    }
  }

  destroy(): void {
    for (const vb of this.vertexBuffers) vb.destroy();
    for (const mat of this.materials) mat.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    this.root.destroy();
  }
}

/**
 * LEVEL 1 — GPU-Instanced Workshop Details for GarageScene.
 * Adds structural steel ceiling purlins, wall conduit ribs, back-perimeter
 * shelving racks + parts crates, LED hanger rods, and floor perimeter studs
 * strictly outside the turntable and camera orbit radius.
 */
export class GarageInstancedArchitecture {
  readonly root: pc.Entity;
  private readonly meshes: pc.Mesh[] = [];
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly vertexBuffers: pc.VertexBuffer[] = [];
  private readonly _stats: InstancingStats;

  constructor(
    app: pc.Application,
    parent: pc.Entity,
    initialEnabled = true
  ) {
    const dev = app.graphicsDevice;
    this.root = new pc.Entity("garage-instanced-arch");
    this.root.enabled = initialEnabled;
    parent.addChild(this.root);

    const rng = createSeededRng(hashVisualSeed("level1-garage"));

    const boxMesh = pc.createBox(dev, { halfExtents: new pc.Vec3(0.5, 0.5, 0.5) });
    const cylMesh = pc.createCylinder(dev, { radius: 0.5, height: 1.0, capSegments: 10 });
    this.meshes.push(boxMesh, cylMesh);

    const steelMat = makeInstMat("#23292F", 0.82, 0.5);
    const crateMat = makeInstMat("#5A4A36", 0.08, 0.25);
    const studMat = makeInstMat("#D49B2A", 0.3, 0.5);
    const pipeMat = makeInstMat("#525C66", 0.78, 0.58);
    this.materials.push(steelMat, crateMat, studMat, pipeMat);

    const gSteel = new InstancedGroupCollector("garage-steel", boxMesh, steelMat, false, true);
    const gPipe = new InstancedGroupCollector("garage-pipes", cylMesh, pipeMat, false, true);
    const gCrate = new InstancedGroupCollector("garage-crates", boxMesh, crateMat, true, true);
    const gStud = new InstancedGroupCollector("garage-studs", boxMesh, studMat, false, true);

    // Ceiling longitudinal steel purlins spanning all trusses
    for (let x = -12; x <= 12; x += 4) {
      gSteel.add(x, 7.98, 0, 0.16, 0.24, 26.2);
    }

    // Overhead LED fixture hanger rods
    const hangerCoords: ReadonlyArray<[number, number]> = [
      [-4.6, 1.6], [-0.4, 1.6], [0.4, 1.6], [4.6, 1.6],
      [-4.2, -5.2], [0, -5.2], [4.2, -5.2]
    ];
    for (const [hx, hz] of hangerCoords) {
      gPipe.add(hx, 7.82, hz, 0.05, 1.05, 0.05);
    }

    // Side-wall vertical electrical conduits & horizontal mid-rails (x = ±15.2)
    for (const side of [-1, 1]) {
      for (let z = -11; z <= 11; z += 2.75) {
        gPipe.add(side * 15.22, 4.1, z, 0.09, 7.8, 0.09);
      }
      gSteel.add(side * 15.2, 2.8, 0, 0.14, 0.16, 26.0);
      gSteel.add(side * 15.2, 5.4, 0, 0.14, 0.16, 26.0);
    }

    // Industrial steel shelving racks + parts crates tucked along far left & right walls
    const rackZList = [-8.5, -1.5, 5.5];
    for (const side of [-1, 1]) {
      const rx = side * 14.0;
      for (const rz of rackZList) {
        // 4 upright rack posts
        for (const dx of [-0.45, 0.45]) {
          for (const dz of [-1.45, 1.45]) {
            gSteel.add(rx + dx, 1.65, rz + dz, 0.08, 3.3, 0.08);
          }
        }
        // 3 horizontal shelf planks + seeded storage crates
        for (let sh = 0; sh < 3; sh++) {
          const sy = 0.72 + sh * 1.08;
          gSteel.add(rx, sy, rz, 0.98, 0.07, 3.0);
          for (let ci = 0; ci < 2; ci++) {
            const cw = 0.62 + rng() * 0.2;
            const ch = 0.42 + rng() * 0.28;
            const cd = 0.72 + rng() * 0.4;
            gCrate.add(
              rx + (rng() - 0.5) * 0.14,
              sy + 0.035 + ch * 0.5,
              rz + (ci === 0 ? -0.68 : 0.68) + (rng() - 0.5) * 0.16,
              cw,
              ch,
              cd,
              0,
              (rng() - 0.5) * 8,
              0
            );
          }
        }
      }
    }

    // Floor safety bay perimeter metallic corner anchor studs
    for (let i = -5; i <= 5; i++) {
      const p = i * 1.04;
      gStud.add(p, 0.025, -5.2, 0.11, 0.03, 0.11);
      gStud.add(p, 0.025, 5.2, 0.11, 0.03, 0.11);
      gStud.add(-5.2, 0.025, p, 0.11, 0.03, 0.11);
      gStud.add(5.2, 0.025, p, 0.11, 0.03, 0.11);
    }

    const collectors = [gSteel, gPipe, gCrate, gStud];
    let totalInstances = 0;
    let drawCalls = 0;
    const groups: Record<string, number> = {};
    for (const c of collectors) {
      const built = c.build(dev, this.root);
      if (built) {
        this.vertexBuffers.push(built.vertexBuffer);
        totalInstances += c.count;
        drawCalls += 1;
        groups[c.name] = c.count;
      }
    }

    this._stats = { totalInstances, drawCalls, groups };
    console.debug(
      `[InstancedGarage] ${totalInstances} instances packed into ${drawCalls} GPU draw calls.`
    );
  }

  get stats(): InstancingStats {
    return this._stats;
  }

  setEnabled(enabled: boolean): void {
    this.root.enabled = enabled;
  }

  destroy(): void {
    for (const vb of this.vertexBuffers) vb.destroy();
    for (const mat of this.materials) mat.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    this.root.destroy();
  }
}
