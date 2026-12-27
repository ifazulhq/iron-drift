import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";
import { createSeededRng, hashVisualSeed } from "../rendering/VisualFeatures";
import {
  makeCorrugatedIndustrialNormals,
  makeRivetedSteelBeamSet,
  makeSkyscraperCurtainNormals,
  makeTerrainRockNormals
} from "./ArenaTextures";

// -------- Pure Deterministic Math Noise (zero external deps) --------
function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2(x * freq, z * freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function ridgedFbm2(x: number, z: number, seed: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(noise2(x * freq, z * freq, seed + o * 53) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.12;
  }
  return sum / norm;
}

/**
 * Generates a closed 360° displaced terrain ring (mountains, foothills, or canyon mesas)
 * with smooth calculated vertex normals and crisp slope/height vertex colors so zero
 * primitive cone/box silhouettes ever appear behind the arena walls.
 */
function buildTerrainRingMesh(
  device: pc.GraphicsDevice,
  innerRadius: number,
  outerRadius: number,
  radialSteps: number,
  angularSteps: number,
  heightFn: (x: number, z: number, radT: number, ang: number) => number,
  colorFn: (x: number, y: number, z: number, slope: number, radT: number) => [number, number, number]
): pc.Mesh {
  const cols = angularSteps + 1;
  const rows = radialSteps + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Uint8Array(vertCount * 4);
  const indices = new Uint32Array(angularSteps * radialSteps * 6);

  for (let r = 0; r < rows; r++) {
    const rt = r / radialSteps;
    const radius = innerRadius + (outerRadius - innerRadius) * rt;
    for (let c = 0; c < cols; c++) {
      const wrapC = c === angularSteps ? 0 : c;
      const ang = (wrapC / angularSteps) * Math.PI * 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;
      const y = heightFn(x, z, rt, ang);
      const vi = r * cols + c;
      positions[vi * 3] = x;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = z;
      uvs[vi * 2] = (c / angularSteps) * 18;
      uvs[vi * 2 + 1] = rt * 4;
    }
  }

  let ii = 0;
  for (let r = 0; r < radialSteps; r++) {
    for (let c = 0; c < angularSteps; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      // Counter-clockwise winding (+Y upward normals, facing arena center cleanly)
      indices[ii++] = a;
      indices[ii++] = b;
      indices[ii++] = d;
      indices[ii++] = b;
      indices[ii++] = e;
      indices[ii++] = d;
    }
  }

  const normals = pc.calculateNormals(positions, indices);

  for (let r = 0; r < rows; r++) {
    const rt = r / radialSteps;
    for (let c = 0; c < cols; c++) {
      const vi = r * cols + c;
      const x = positions[vi * 3]!;
      const y = positions[vi * 3 + 1]!;
      const z = positions[vi * 3 + 2]!;
      const ny = normals[vi * 3 + 1]!;
      const slope = 1 - Math.max(0, Math.min(1, Math.abs(ny)));
      const [cr, cg, cb] = colorFn(x, y, z, slope, rt);
      colors[vi * 4] = Math.max(0, Math.min(255, Math.round(cr * 255)));
      colors[vi * 4 + 1] = Math.max(0, Math.min(255, Math.round(cg * 255)));
      colors[vi * 4 + 2] = Math.max(0, Math.min(255, Math.round(cb * 255)));
      colors[vi * 4 + 3] = 255;
    }
  }

  const mesh = new pc.Mesh(device);
  mesh.setPositions(positions);
  mesh.setNormals(normals);
  mesh.setUvs(0, uvs);
  mesh.setColors32(colors);
  mesh.setIndices(indices);
  mesh.update();
  return mesh;
}

/**
 * High-resolution 1024×1024 skyscraper glass curtain-wall facade textures
 * (diffuse + selective emissive where ~62% of offices stay dark for real night depth).
 */
function makeSkyscraperFacadeTextures(device: pc.GraphicsDevice): {
  diffuse: pc.Texture;
  emissive: pc.Texture;
} {
  const w = 512;
  const h = 1024;
  const diffCanvas = document.createElement("canvas");
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dctx = diffCanvas.getContext("2d")!;

  const emCanvas = document.createElement("canvas");
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext("2d")!;

  const rng = createSeededRng(hashVisualSeed("neon-facade-v2"));

  // Deep reflective curtain-wall steel/glass base
  dctx.fillStyle = "#161C29";
  dctx.fillRect(0, 0, w, h);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, w, h);

  const cols = 16;
  const rows = 44;
  const cellW = w / cols;
  const cellH = h / rows;

  // Floor spandrel slabs & mechanical dark refuge bands every 14 floors
  for (let row = 0; row < rows; row++) {
    const isMechBand = row % 14 === 13;
    const y = row * cellH;
    // Spandrel concrete/aluminum horizontal divider
    dctx.fillStyle = isMechBand ? "#121722" : "#1E2636";
    dctx.fillRect(0, y, w, isMechBand ? cellH : 6);

    if (isMechBand) {
      // Louvered dark vent band across entire mechanical floor
      dctx.fillStyle = "#0D111A";
      for (let ly = y + 3; ly < y + cellH - 2; ly += 4) {
        dctx.fillRect(0, ly, w, 2);
      }
      continue;
    }

    // Subtle per-floor occupancy cluster realism (lit office wings vs dark empty floors)
    const floorOcc = rng() < 0.35 ? 0.62 : 0.22;
    const floorWarmth = rng();

    for (let col = 0; col < cols; col++) {
      const x = col * cellW;
      const winX = x + 3;
      const winY = y + 6;
      const winW = cellW - 6;
      const winH = cellH - 8;

      // Subtle cool sky tint on dark glass panes
      const darkTone = 22 + Math.floor(rng() * 18);
      dctx.fillStyle = `rgb(${darkTone}, ${darkTone + 10}, ${darkTone + 26})`;
      dctx.fillRect(winX, winY, winW, winH);

      // Blinds variation on top half
      if (rng() < 0.38) {
        dctx.fillStyle = "rgba(8,10,16,0.45)";
        dctx.fillRect(winX, winY, winW, winH * (0.25 + rng() * 0.35));
      }

      if (rng() < floorOcc) {
        const pick = rng();
        let colCss: string;
        if (pick < 0.56) {
          // Warm interior office tungsten/fluorescent (natural metropolitan look)
          colCss = floorWarmth > 0.45 ? "#FFD8A0" : "#FFE7C2";
        } else if (pick < 0.8) {
          // Crisp cyan-cool workstation glow
          colCss = "#7AD7FF";
        } else if (pick < 0.94) {
          // Pale blue-white LED
          colCss = "#D4ECFF";
        } else {
          // Rare subtle magenta accent room
          colCss = "#F06CE8";
        }
        const alpha = 0.42 + rng() * 0.55;
        ectx.globalAlpha = alpha;
        ectx.fillStyle = colCss;
        ectx.fillRect(winX + 1, winY + 1, winW - 2, winH - 2);
        // Subtle interior ceiling fixture shadow band
        ectx.fillStyle = "rgba(0,0,0,0.28)";
        ectx.fillRect(winX + 1, winY + winH * 0.65, winW - 2, winH * 0.35);
        ectx.globalAlpha = 1;

        dctx.globalAlpha = 0.4;
        dctx.fillStyle = colCss;
        dctx.fillRect(winX, winY, winW, winH);
        dctx.globalAlpha = 1;
      }
    }
  }

  // Vertical anodized aluminum mullions
  dctx.fillStyle = "#10141E";
  for (let col = 0; col <= cols; col++) {
    dctx.fillRect(col * cellW - 1, 0, 2, h);
  }

  const mkTex = (canvas: HTMLCanvasElement): pc.Texture => {
    const tex = new pc.Texture(device, {
      width: canvas.width,
      height: canvas.height,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true
    });
    tex.setSource(canvas);
    tex.addressU = pc.ADDRESS_REPEAT;
    tex.addressV = pc.ADDRESS_REPEAT;
    tex.anisotropy = 4;
    return tex;
  };

  return { diffuse: mkTex(diffCanvas), emissive: mkTex(emCanvas) };
}

/**
 * Generates corrugated weathered heavy industrial steel-mill hall facade textures
 * (vertical siding ribs + soot bands + glowing molten furnace slit windows).
 */
function makeFoundryHallTextures(device: pc.GraphicsDevice): {
  diffuse: pc.Texture;
  emissive: pc.Texture;
} {
  const s = 512;
  const dCan = document.createElement("canvas");
  dCan.width = s;
  dCan.height = s;
  const dctx = dCan.getContext("2d")!;

  const eCan = document.createElement("canvas");
  eCan.width = s;
  eCan.height = s;
  const ectx = eCan.getContext("2d")!;

  dctx.fillStyle = "#3A3634";
  dctx.fillRect(0, 0, s, s);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, s, s);

  // Corrugated steel vertical siding ribs + rust wash
  for (let x = 0; x < s; x += 8) {
    dctx.fillStyle = x % 16 === 0 ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.06)";
    dctx.fillRect(x, 0, 4, s);
  }
  const soot = dctx.createLinearGradient(0, 0, 0, s);
  soot.addColorStop(0, "rgba(18,16,16,0.55)");
  soot.addColorStop(0.55, "rgba(80,46,28,0.18)");
  soot.addColorStop(1, "rgba(20,16,14,0.68)");
  dctx.fillStyle = soot;
  dctx.fillRect(0, 0, s, s);

  // Horizontal steel girts / bracing bands
  dctx.fillStyle = "#222427";
  for (let y = 0; y < s; y += 96) {
    dctx.fillRect(0, y, s, 8);
  }

  // Industrial clerestory slit windows (some dark, some glowing amber smelter light)
  const rng = createSeededRng(hashVisualSeed("foundry-hall-tex"));
  for (let row = 0; row < 4; row++) {
    const wy = 48 + row * 116;
    for (let col = 0; col < 6; col++) {
      const wx = 18 + col * 82;
      dctx.fillStyle = "#181B20";
      dctx.fillRect(wx, wy, 56, 26);
      if (rng() < 0.42) {
        const colCss = rng() < 0.72 ? "#FFA64D" : "#FFD291";
        ectx.fillStyle = colCss;
        ectx.globalAlpha = 0.55 + rng() * 0.4;
        ectx.fillRect(wx + 2, wy + 2, 52, 22);
        ectx.globalAlpha = 1;
      }
      // Mullion grid
      dctx.fillStyle = "#24272B";
      dctx.fillRect(wx + 18, wy, 3, 26);
      dctx.fillRect(wx + 37, wy, 3, 26);
    }
  }

  const mkTex = (canvas: HTMLCanvasElement): pc.Texture => {
    const tex = new pc.Texture(device, {
      width: canvas.width,
      height: canvas.height,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true
    });
    tex.setSource(canvas);
    tex.addressU = pc.ADDRESS_REPEAT;
    tex.addressV = pc.ADDRESS_REPEAT;
    tex.anisotropy = 4;
    return tex;
  };

  return { diffuse: mkTex(dCan), emissive: mkTex(eCan) };
}

/**
 * Red-and-white aviation hazard banded riveted concrete smokestack texture.
 */
function makeSmokestackTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 256;
  const h = 512;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = "#6F6862";
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical soot weathering & horizontal pour rings
  for (let y = 0; y < h; y += 24) {
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(0, y, w, 2);
  }
  const soot = ctx.createLinearGradient(0, 0, 0, h);
  soot.addColorStop(0, "rgba(18,16,15,0.68)");
  soot.addColorStop(0.28, "rgba(20,18,18,0.12)");
  soot.addColorStop(1, "rgba(25,22,20,0.35)");
  ctx.fillStyle = soot;
  ctx.fillRect(0, 0, w, h);

  // Red & white aircraft warning bands near the top
  const bands: ReadonlyArray<[number, number, string]> = [
    [36, 48, "#B63A28"],
    [84, 42, "#D8D4CD"],
    [126, 46, "#B63A28"],
    [172, 40, "#D8D4CD"]
  ];
  for (const [y, bh, color] of bands) {
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = color;
    ctx.fillRect(0, y, w, bh);
  }
  ctx.globalAlpha = 1;

  const tex = new pc.Texture(device, {
    width: w,
    height: h,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(can);
  tex.addressU = pc.ADDRESS_REPEAT;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

/**
 * Generates a realistic 360° distant architectural/geological skyline per biome:
 *  - `frostbite`: ridged multifractal alpine mountain range (granite cliffs + snow basins) + conifer ridges
 *  - `dust_devil`: terraced stratified red-rock mesas/buttes + trussed oil derricks, conveyor sheds & radio masts
 *  - `neon_district`: stepped glass curtain-wall skyscrapers with real window grids, spires & beacons
 *  - `foundry_pit`: corrugated steel-mill halls, blast furnaces, banded smokestacks & cooling towers
 */
export class RealisticSkylineBuilder {
  readonly root: pc.Entity;
  private readonly meshes: pc.Mesh[] = [];
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly textures: pc.Texture[] = [];

  constructor(app: pc.Application, parent: pc.Entity, arenaId: ArenaId) {
    this.root = new pc.Entity(`realistic-skyline-${arenaId}`);
    parent.addChild(this.root);

    const dev = app.graphicsDevice;
    const rng = createSeededRng(hashVisualSeed(`skyline-v2-${arenaId}`));

    if (arenaId === "frostbite") {
      this.buildAlpineMountains(dev, rng);
    } else if (arenaId === "dust_devil") {
      this.buildDesertCanyonAndIndustry(dev, rng);
    } else if (arenaId === "neon_district") {
      this.buildMetroSkyline(dev, rng);
    } else {
      this.buildFoundryComplex(dev, rng);
    }
  }

  private addMeshEntity(
    name: string,
    mesh: pc.Mesh,
    mat: pc.StandardMaterial,
    px = 0,
    py = 0,
    pz = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ): pc.Entity {
    const mi = new pc.MeshInstance(mesh, mat);
    mi.cull = false;
    mi.castShadow = false;
    mi.receiveShadow = false;
    const e = new pc.Entity(name);
    e.addComponent("render", { meshInstances: [mi], castShadows: false, receiveShadows: false });
    e.setPosition(px, py, pz);
    if (rx || ry || rz) e.setEulerAngles(rx, ry, rz);
    if (sx !== 1 || sy !== 1 || sz !== 1) e.setLocalScale(sx, sy, sz);
    this.root.addChild(e);
    return e;
  }

  private buildAlpineMountains(dev: pc.GraphicsDevice, rng: () => number): void {
    const rockMaps = makeTerrainRockNormals(dev, false);
    this.textures.push(rockMaps.normal, rockMaps.gloss);
    // Vertex-colored standard material lit by arctic sun with rock crags & snow sparkle
    const mtnMat = new pc.StandardMaterial();
    mtnMat.diffuse = new pc.Color(1, 1, 1);
    mtnMat.diffuseVertexColor = true;
    mtnMat.normalMap = rockMaps.normal;
    mtnMat.normalMapTiling.set(16, 6);
    mtnMat.bumpiness = 1.45;
    mtnMat.glossMap = rockMaps.gloss;
    mtnMat.glossMapTiling.set(16, 6);
    mtnMat.glossInvert = false;
    mtnMat.metalness = 0.08;
    mtnMat.gloss = 0.62;
    mtnMat.useMetalness = true;
    mtnMat.update();
    this.materials.push(mtnMat);

    // Outer towering jagged alpine massif (ridgelines 52–108m tall with glacial saddles & arêtes)
    const outerMesh = buildTerrainRingMesh(
      dev,
      118,
      285,
      22,
      168,
      (x, z, rt, ang) => {
        const ridge = ridgedFbm2(x * 0.0085, z * 0.0085, 701, 5);
        const macro = fbm2(x * 0.0042, z * 0.0042, 419, 3);
        const saddle = 0.55 + 0.45 * Math.sin(ang * 5 + macro * 3.1);
        const envelope = Math.sin(rt * Math.PI); // taper neatly at inner & outer skirt
        const peakH = (28 + ridge * 78 * saddle + macro * 20) * Math.pow(envelope, 0.72);
        return -3.0 + peakH;
      },
      (_x, y, _z, slope, rt) => {
        // Steep slopes expose dark slate-granite cliff rock; flatter basins/ridges hold crisp snow
        const snowLine = 0.34 + rt * 0.22;
        const snowBlend = Math.max(0, Math.min(1, (snowLine - slope + 0.22) / 0.24 + (y > 68 ? 0.25 : 0)));
        const rockR = 0.22 + rt * 0.14;
        const rockG = 0.26 + rt * 0.14;
        const rockB = 0.32 + rt * 0.16;
        const snowR = 0.88 - rt * 0.06;
        const snowG = 0.92 - rt * 0.04;
        const snowB = 0.97;
        return [
          rockR + (snowR - rockR) * snowBlend,
          rockG + (snowG - rockG) * snowBlend,
          rockB + (snowB - rockB) * snowBlend
        ];
      }
    );
    this.meshes.push(outerMesh);
    this.addMeshEntity("alpine-outer-range", outerMesh, mtnMat);

    // Closer rocky snow-dusted foothills (breaks up horizontal wall seam naturally)
    const innerMesh = buildTerrainRingMesh(
      dev,
      82,
      148,
      10,
      128,
      (x, z, rt) => {
        const n = ridgedFbm2(x * 0.014, z * 0.014, 911, 4);
        const env = Math.sin(rt * Math.PI);
        return -2.5 + (10 + n * 24) * env;
      },
      (_x, _y, _z, slope) => {
        const sb = Math.max(0, Math.min(1, (0.44 - slope) / 0.26));
        return [0.28 + sb * 0.56, 0.33 + sb * 0.54, 0.39 + sb * 0.53];
      }
    );
    this.meshes.push(innerMesh);
    this.addMeshEntity("alpine-inner-foothills", innerMesh, mtnMat);

    // Crisp multi-tier snow-dusted spruce pines clustered along foothills
    const pineMat = new pc.StandardMaterial();
    pineMat.diffuse = new pc.Color().fromString("#1F332C");
    pineMat.metalness = 0.02;
    pineMat.gloss = 0.16;
    pineMat.useMetalness = true;
    pineMat.update();
    this.materials.push(pineMat);

    const snowCapMat = new pc.StandardMaterial();
    snowCapMat.diffuse = new pc.Color().fromString("#D9E7F2");
    snowCapMat.metalness = 0.02;
    snowCapMat.gloss = 0.22;
    snowCapMat.useMetalness = true;
    snowCapMat.update();
    this.materials.push(snowCapMat);

    const tierMesh = pc.createCone(dev, { baseRadius: 0.5, peakRadius: 0.06, height: 1.0, capSegments: 7 });
    this.meshes.push(tierMesh);
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const rad = 84 + rng() * 24;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const baseH = 10 + rng() * 8;
      for (let t = 0; t < 3; t++) {
        const w = (4.8 - t * 1.15) * (0.85 + rng() * 0.3);
        const h = baseH * (0.48 - t * 0.08);
        this.addMeshEntity(
          `alpine-pine-${i}-${t}`,
          tierMesh,
          t === 2 ? snowCapMat : pineMat,
          tx,
          4.0 + t * (baseH * 0.26),
          tz,
          0,
          rng() * 360,
          0,
          w,
          h,
          w
        );
      }
    }
  }

  private buildDesertCanyonAndIndustry(dev: pc.GraphicsDevice, rng: () => number): void {
    const strataMaps = makeTerrainRockNormals(dev, true);
    const shedMaps = makeCorrugatedIndustrialNormals(dev, 20);
    const rustSet = makeRivetedSteelBeamSet(dev, "#634637", 743);
    this.textures.push(
      strataMaps.normal,
      strataMaps.gloss,
      shedMaps.normal,
      shedMaps.gloss,
      rustSet.diffuse,
      rustSet.normal,
      rustSet.gloss
    );

    const mesaMat = new pc.StandardMaterial();
    mesaMat.diffuse = new pc.Color(1, 1, 1);
    mesaMat.diffuseVertexColor = true;
    mesaMat.normalMap = strataMaps.normal;
    mesaMat.normalMapTiling.set(14, 5);
    mesaMat.bumpiness = 1.6;
    mesaMat.glossMap = strataMaps.gloss;
    mesaMat.glossMapTiling.set(14, 5);
    mesaMat.glossInvert = false;
    mesaMat.metalness = 0.04;
    mesaMat.gloss = 0.34;
    mesaMat.useMetalness = true;
    mesaMat.update();
    this.materials.push(mesaMat);

    // Sculpted 360° Monument Valley / Moab terraced sandstone mesas & eroded canyon rim
    const canyonMesh = buildTerrainRingMesh(
      dev,
      106,
      275,
      22,
      168,
      (x, z, rt, ang) => {
        const raw = fbm2(x * 0.0075, z * 0.0075, 223, 4);
        const detail = noise2(x * 0.025, z * 0.025, 509);
        const mesaMask = Math.max(0, Math.sin(ang * 3.5 + raw * 3.8));
        // Flat-top stepped sedimentary plateau terrace quantization!
        const plateauRaw = (raw * 0.8 + detail * 0.2) * (0.48 + 0.52 * mesaMask);
        const quantized =
          plateauRaw > 0.58
            ? 0.72 + (plateauRaw - 0.58) * 0.16
            : plateauRaw > 0.34
              ? 0.4 + (plateauRaw - 0.34) * 0.75
              : plateauRaw * 1.1;
        const env = Math.sin(rt * Math.PI);
        return -3.0 + quantized * 76 * Math.pow(env, 0.55);
      },
      (_x, y, _z, slope) => {
        // Horizontal sedimentary bedding bands (ochre, terracotta, rust, pale buff sandstone)
        const band = Math.sin(y * 0.55) * 0.5 + 0.5;
        const fine = Math.sin(y * 1.9 + slope * 4) * 0.5 + 0.5;
        const r = 0.56 + band * 0.22 + fine * 0.06 - slope * 0.08;
        const g = 0.3 + band * 0.15 + fine * 0.04 - slope * 0.05;
        const b = 0.19 + band * 0.09 + fine * 0.03;
        return [r, g, b];
      }
    );
    this.meshes.push(canyonMesh);
    this.addMeshEntity("dust-canyon-mesas", canyonMesh, mesaMat);

    // Secondary rugged talus foothills ringing just outside the arena wall
    const talusMesh = buildTerrainRingMesh(
      dev,
      78,
      128,
      8,
      120,
      (x, z, rt) => {
        const n = ridgedFbm2(x * 0.018, z * 0.018, 613, 3);
        return -2.5 + (6 + n * 18) * Math.sin(rt * Math.PI);
      },
      (_x, y) => {
        const band = Math.sin(y * 0.9) * 0.5 + 0.5;
        return [0.52 + band * 0.16, 0.31 + band * 0.1, 0.2 + band * 0.06];
      }
    );
    this.meshes.push(talusMesh);
    this.addMeshEntity("dust-canyon-talus", talusMesh, mesaMat);

    // Realistic weathered steel desert mining / oilfield derricks, conveyor sheds & radio masts
    const rustSteel = new pc.StandardMaterial();
    rustSteel.diffuse = new pc.Color(1, 1, 1);
    rustSteel.diffuseMap = rustSet.diffuse;
    rustSteel.normalMap = rustSet.normal;
    rustSteel.bumpiness = 1.3;
    rustSteel.glossMap = rustSet.gloss;
    rustSteel.glossInvert = false;
    rustSteel.metalness = 0.68;
    rustSteel.gloss = 0.56;
    rustSteel.useMetalness = true;
    rustSteel.update();
    const corrugatedMat = new pc.StandardMaterial();
    corrugatedMat.diffuse = new pc.Color().fromString("#9E7E64");
    corrugatedMat.normalMap = shedMaps.normal;
    corrugatedMat.normalMapTiling.set(3, 2);
    corrugatedMat.bumpiness = 1.35;
    corrugatedMat.glossMap = shedMaps.gloss;
    corrugatedMat.glossMapTiling.set(3, 2);
    corrugatedMat.glossInvert = false;
    corrugatedMat.metalness = 0.42;
    corrugatedMat.gloss = 0.52;
    corrugatedMat.useMetalness = true;
    corrugatedMat.update();
    const beaconRed = new pc.StandardMaterial();
    beaconRed.diffuse = new pc.Color().fromString("#FF4422");
    beaconRed.emissive = new pc.Color().fromString("#FF3A1A");
    beaconRed.emissiveIntensity = 4.9;
    beaconRed.update();
    this.materials.push(rustSteel, corrugatedMat, beaconRed);

    const box = pc.createBox(dev, { halfExtents: new pc.Vec3(0.5, 0.5, 0.5) });
    const cyl = pc.createCylinder(dev, { radius: 0.5, height: 1.0, capSegments: 16 });
    this.meshes.push(box, cyl);

    // 4 tall cross-braced oil derrick towers + 2 desert radio relay masts
    const derrickAngles = [0.4, 2.0, 3.65, 5.15];
    derrickAngles.forEach((ang, idx) => {
      const rad = 92 + (idx % 2) * 10;
      const dx = Math.cos(ang) * rad;
      const dz = Math.sin(ang) * rad;
      const h = 28 + rng() * 10;
      // 4 angled lattice corner legs
      for (const lx of [-1, 1]) {
        for (const lz of [-1, 1]) {
          this.addMeshEntity(
            `derrick-leg-${idx}-${lx}-${lz}`,
            box,
            rustSteel,
            dx + lx * 1.4,
            h * 0.5,
            dz + lz * 1.4,
            lz * 4.5,
            0,
            -lx * 4.5,
            0.38,
            h,
            0.38
          );
        }
      }
      // Horizontal truss rings
      for (let t = 0; t < 5; t++) {
        const ty = 4 + t * (h / 5.5);
        const span = 4.6 - t * 0.58;
        this.addMeshEntity(`derrick-ring-a-${idx}-${t}`, box, rustSteel, dx, ty, dz + span * 0.5, 0, 0, 0, span, 0.28, 0.28);
        this.addMeshEntity(`derrick-ring-b-${idx}-${t}`, box, rustSteel, dx, ty, dz - span * 0.5, 0, 0, 0, span, 0.28, 0.28);
        this.addMeshEntity(`derrick-ring-c-${idx}-${t}`, box, rustSteel, dx + span * 0.5, ty, dz, 0, 0, 0, 0.28, 0.28, span);
        this.addMeshEntity(`derrick-ring-d-${idx}-${t}`, box, rustSteel, dx - span * 0.5, ty, dz, 0, 0, 0, 0.28, 0.28, span);
      }
      // Crown block + red aviation strobe
      this.addMeshEntity(`derrick-crown-${idx}`, box, corrugatedMat, dx, h + 0.8, dz, 0, 0, 0, 2.2, 1.4, 2.2);
      this.addMeshEntity(`derrick-beacon-${idx}`, cyl, beaconRed, dx, h + 2.0, dz, 0, 0, 0, 0.5, 0.5, 0.5);
    });

    // Corrugated ore crusher shed & sloped conveyor trestle
    const shedAngles = [1.2, 4.4];
    shedAngles.forEach((ang, idx) => {
      const sx = Math.cos(ang) * 90;
      const sz = Math.sin(ang) * 90;
      const yaw = (-ang * 180) / Math.PI + 90;
      this.addMeshEntity(`quarry-shed-${idx}`, box, corrugatedMat, sx, 8, sz, 0, yaw, 0, 20, 16, 12);
      this.addMeshEntity(`quarry-roof-${idx}`, box, rustSteel, sx, 16.5, sz, 0, yaw, 0, 21, 1.1, 13);
      // Paired riveted storage silos with domed caps
      this.addMeshEntity(`quarry-silo-${idx}`, cyl, rustSteel, sx + 14 * Math.cos(ang + 1.5), 11, sz + 14 * Math.sin(ang + 1.5), 0, 0, 0, 7.5, 22, 7.5);
    });
  }

  private buildMetroSkyline(dev: pc.GraphicsDevice, rng: () => number): void {
    const facade = makeSkyscraperFacadeTextures(dev);
    const curtainMaps = makeSkyscraperCurtainNormals(dev);
    const steelTrim = makeRivetedSteelBeamSet(dev, "#182030", 853);
    this.textures.push(
      facade.diffuse,
      facade.emissive,
      curtainMaps.normal,
      curtainMaps.gloss,
      steelTrim.diffuse,
      steelTrim.normal,
      steelTrim.gloss
    );

    const towerMat = new pc.StandardMaterial();
    towerMat.diffuseMap = facade.diffuse;
    towerMat.normalMap = curtainMaps.normal;
    towerMat.normalMapTiling.set(2, 3);
    towerMat.bumpiness = 0.95;
    towerMat.glossMap = curtainMaps.gloss;
    towerMat.glossMapTiling.set(2, 3);
    towerMat.glossInvert = false;
    towerMat.emissiveMap = facade.emissive;
    towerMat.emissive = new pc.Color(1, 1, 1);
    towerMat.emissiveIntensity = 2.95;
    towerMat.metalness = 0.72;
    towerMat.gloss = 0.92;
    towerMat.useMetalness = true;
    towerMat.update();

    const coreDarkMat = new pc.StandardMaterial();
    coreDarkMat.diffuse = new pc.Color(1, 1, 1);
    coreDarkMat.diffuseMap = steelTrim.diffuse;
    coreDarkMat.normalMap = steelTrim.normal;
    coreDarkMat.bumpiness = 1.15;
    coreDarkMat.glossMap = steelTrim.gloss;
    coreDarkMat.glossInvert = false;
    coreDarkMat.metalness = 0.8;
    coreDarkMat.gloss = 0.7;
    coreDarkMat.useMetalness = true;
    coreDarkMat.update();

    const cyanAccent = new pc.StandardMaterial();
    cyanAccent.diffuse = new pc.Color().fromString("#39B9D8");
    cyanAccent.emissive = new pc.Color().fromString("#39B9D8");
    cyanAccent.emissiveIntensity = 4.8;
    cyanAccent.update();

    const magentaAccent = new pc.StandardMaterial();
    magentaAccent.diffuse = new pc.Color().fromString("#FF4FD8");
    magentaAccent.emissive = new pc.Color().fromString("#FF4FD8");
    magentaAccent.emissiveIntensity = 4.4;
    magentaAccent.update();

    const redBeacon = new pc.StandardMaterial();
    redBeacon.diffuse = new pc.Color().fromString("#FF3030");
    redBeacon.emissive = new pc.Color().fromString("#FF2222");
    redBeacon.emissiveIntensity = 5.6;
    redBeacon.update();

    this.materials.push(towerMat, coreDarkMat, cyanAccent, magentaAccent, redBeacon);

    const box = pc.createBox(dev, { halfExtents: new pc.Vec3(0.5, 0.5, 0.5) });
    const cyl = pc.createCylinder(dev, { radius: 0.5, height: 1.0, capSegments: 12 });
    this.meshes.push(box, cyl);

    // 2 concentric rings of stepped setback skyscrapers with crowns, spires & beacons
    const rings: ReadonlyArray<{ count: number; minR: number; maxR: number; minH: number; maxH: number }> = [
      { count: 16, minR: 92, maxR: 112, minH: 38, maxH: 76 },
      { count: 22, minR: 132, maxR: 185, minH: 58, maxH: 138 }
    ];

    rings.forEach((ring, ri) => {
      for (let i = 0; i < ring.count; i++) {
        const ang = (i / ring.count) * Math.PI * 2 + ri * 0.14 + (rng() - 0.5) * 0.08;
        const rad = ring.minR + rng() * (ring.maxR - ring.minR);
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad;
        const w = 13 + rng() * 11;
        const d = 13 + rng() * 10;
        const h = ring.minH + rng() * (ring.maxH - ring.minH);
        const yaw = (-ang * 180) / Math.PI + 90;

        // Main curtain-wall shaft
        this.addMeshEntity(`sky-tower-${ri}-${i}`, box, towerMat, bx, h * 0.5, bz, 0, yaw, 0, w, h, d);
        // Dark rooftop mechanical crown setback
        const crownH = 5 + rng() * 10;
        this.addMeshEntity(`sky-crown-${ri}-${i}`, box, coreDarkMat, bx, h + crownH * 0.5, bz, 0, yaw, 0, w * 0.72, crownH, d * 0.72);

        // Occasional sleek spire mast + red aviation warning strobe
        if (rng() > 0.35) {
          const spireH = 12 + rng() * 24;
          this.addMeshEntity(`sky-spire-${ri}-${i}`, cyl, coreDarkMat, bx, h + crownH + spireH * 0.5, bz, 0, 0, 0, 0.55, spireH, 0.55);
          this.addMeshEntity(`sky-beacon-${ri}-${i}`, box, redBeacon, bx, h + crownH + spireH + 0.4, bz, 0, 0, 0, 0.8, 0.8, 0.8);
        }

        // Restrained thin architectural crown trim light (NOT giant sticker rectangles!)
        if (i % 3 === 0) {
          const stripMat = i % 6 === 0 ? cyanAccent : magentaAccent;
          this.addMeshEntity(`sky-trim-${ri}-${i}`, box, stripMat, bx, h - 0.6, bz, 0, yaw, 0, w + 0.35, 0.55, d + 0.35);
        }
      }
    });
  }

  private buildFoundryComplex(dev: pc.GraphicsDevice, rng: () => number): void {
    const hall = makeFoundryHallTextures(dev);
    const stackTex = makeSmokestackTexture(dev);
    const millNorms = makeCorrugatedIndustrialNormals(dev, 32);
    const stackNorms = makeCorrugatedIndustrialNormals(dev, 14);
    const trussSet = makeRivetedSteelBeamSet(dev, "#353C44", 907);
    this.textures.push(
      hall.diffuse,
      hall.emissive,
      stackTex,
      millNorms.normal,
      millNorms.gloss,
      stackNorms.normal,
      stackNorms.gloss,
      trussSet.diffuse,
      trussSet.normal,
      trussSet.gloss
    );

    const hallMat = new pc.StandardMaterial();
    hallMat.diffuseMap = hall.diffuse;
    hallMat.normalMap = millNorms.normal;
    hallMat.normalMapTiling.set(2, 1);
    hallMat.bumpiness = 1.4;
    hallMat.glossMap = millNorms.gloss;
    hallMat.glossMapTiling.set(2, 1);
    hallMat.glossInvert = false;
    hallMat.emissiveMap = hall.emissive;
    hallMat.emissive = new pc.Color(1, 1, 1);
    hallMat.emissiveIntensity = 2.85;
    hallMat.metalness = 0.62;
    hallMat.gloss = 0.64;
    hallMat.useMetalness = true;
    hallMat.update();

    const stackMat = new pc.StandardMaterial();
    stackMat.diffuseMap = stackTex;
    stackMat.normalMap = stackNorms.normal;
    stackMat.normalMapTiling.set(2, 2);
    stackMat.bumpiness = 1.15;
    stackMat.glossMap = stackNorms.gloss;
    stackMat.glossInvert = false;
    stackMat.metalness = 0.34;
    stackMat.gloss = 0.44;
    stackMat.useMetalness = true;
    stackMat.update();

    const steelMat = new pc.StandardMaterial();
    steelMat.diffuse = new pc.Color(1, 1, 1);
    steelMat.diffuseMap = trussSet.diffuse;
    steelMat.normalMap = trussSet.normal;
    steelMat.bumpiness = 1.25;
    steelMat.glossMap = trussSet.gloss;
    steelMat.glossInvert = false;
    steelMat.metalness = 0.78;
    steelMat.gloss = 0.62;
    steelMat.useMetalness = true;
    steelMat.update();

    const beaconRed = new pc.StandardMaterial();
    beaconRed.diffuse = new pc.Color().fromString("#FF3A24");
    beaconRed.emissive = new pc.Color().fromString("#FF3218");
    beaconRed.emissiveIntensity = 5.2;
    beaconRed.update();

    this.materials.push(hallMat, stackMat, steelMat, beaconRed);

    const box = pc.createBox(dev, { halfExtents: new pc.Vec3(0.5, 0.5, 0.5) });
    const cyl = pc.createCylinder(dev, { radius: 0.5, height: 1.0, capSegments: 20 });
    const stackCyl = pc.createCylinder(dev, { radius: 0.5, height: 1.0, capSegments: 20 });
    const coolingCone = pc.createCone(dev, { baseRadius: 0.55, peakRadius: 0.32, height: 1.0, capSegments: 24 });
    this.meshes.push(box, cyl, stackCyl, coolingCone);

    // Ring of realistic corrugated heavy steel-mill halls with sawtooth roof monitors
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.1;
      const rad = 98 + rng() * 18;
      const hx = Math.cos(ang) * rad;
      const hz = Math.sin(ang) * rad;
      const hw = 24 + rng() * 14;
      const hh = 18 + rng() * 18;
      const hd = 16 + rng() * 8;
      const yaw = (-ang * 180) / Math.PI + 90;
      this.addMeshEntity(`mill-hall-${i}`, box, hallMat, hx, hh * 0.5, hz, 0, yaw, 0, hw, hh, hd);
      // Roof monitor penthouse & sloped steel coping
      this.addMeshEntity(`mill-cap-${i}`, box, steelMat, hx, hh + 0.9, hz, 0, yaw, 0, hw + 0.6, 1.8, hd + 0.6);
      this.addMeshEntity(`mill-monitor-${i}`, box, hallMat, hx, hh + 3.2, hz, 0, yaw, 0, hw * 0.68, 3.0, hd * 0.38);
    }

    // 6 tall riveted red/white banded smokestacks with aviation warning beacons
    const stackAngles = [0.25, 1.05, 2.25, 3.15, 4.35, 5.45];
    stackAngles.forEach((ang, i) => {
      const rad = 118 + (i % 2) * 14;
      const sx = Math.cos(ang) * rad;
      const sz = Math.sin(ang) * rad;
      const sh = 46 + (i % 3) * 10;
      this.addMeshEntity(`smokestack-${i}`, stackCyl, stackMat, sx, sh * 0.5, sz, 0, 0, 0, 5.2, sh, 5.2);
      // Steel catwalk collar ring + red aircraft warning lamp
      this.addMeshEntity(`stack-collar-${i}`, cyl, steelMat, sx, sh * 0.78, sz, 0, 0, 0, 6.2, 1.2, 6.2);
      this.addMeshEntity(`stack-beacon-${i}`, box, beaconRed, sx, sh + 0.6, sz, 0, 0, 0, 0.9, 0.9, 0.9);
    });

    // 3 hyperbolic-profile cooling towers in distant rear backdrop
    const towerAngles = [2.6, 3.7, 5.0];
    towerAngles.forEach((ang, i) => {
      const tx = Math.cos(ang) * 155;
      const tz = Math.sin(ang) * 155;
      this.addMeshEntity(`cooling-tower-${i}`, coolingCone, stackMat, tx, 22, tz, 0, 0, 0, 32, 44, 32);
    });
  }

  destroy(): void {
    for (const m of this.materials) m.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    for (const tex of this.textures) tex.destroy();
    this.root.destroy();
  }
}
