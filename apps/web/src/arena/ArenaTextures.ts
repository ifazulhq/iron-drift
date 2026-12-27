import * as pc from "playcanvas";
import type { ArenaId } from "@iron-drift/shared";

export interface ProceduralPbrSet {
  readonly diffuse: pc.Texture;
  readonly normal: pc.Texture;
  readonly gloss: pc.Texture;
}

function hashNoise(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashNoise(ix, iy, seed);
  const b = hashNoise(ix + 1, iy, seed);
  const c = hashNoise(ix, iy + 1, seed);
  const d = hashNoise(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 29);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/**
 * Converts a scalar height buffer (0..1) into a seamless tangent-space RGB normal map texture.
 */
function heightToNormalTexture(
  device: pc.GraphicsDevice,
  height: Float32Array,
  size: number,
  strength: number
): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const at = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx] ?? 0.5;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new pc.Texture(device, {
    width: size,
    height: size,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = pc.ADDRESS_REPEAT;
  tex.addressV = pc.ADDRESS_REPEAT;
  tex.anisotropy = Math.min(8, device.maxAnisotropy ?? 4);
  return tex;
}

function makeCanvasTexture(
  device: pc.GraphicsDevice,
  canvas: HTMLCanvasElement,
  repeatU = true,
  repeatV = true
): pc.Texture {
  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = repeatU ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = repeatV ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE;
  tex.anisotropy = Math.min(8, device.maxAnisotropy ?? 4);
  return tex;
}

function makeGlossCanvasFromArray(size: number, glossArr: Float32Array): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round((glossArr[i] ?? 0.4) * 255)));
    d[i * 4] = v;
    d[i * 4 + 1] = v;
    d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Rolled painted structural steel with flange rivets, seam plates, subtle rain rust,
 * and chipped bare-metal specular edges (for wall columns, caps, rails, bunker trims, cranes).
 */
export function makeRivetedSteelBeamSet(
  device: pc.GraphicsDevice,
  baseHex: string,
  seed = 101
): ProceduralPbrSet {
  const size = 256;
  const dCan = document.createElement("canvas");
  dCan.width = size;
  dCan.height = size;
  const dctx = dCan.getContext("2d")!;
  const baseCol = new pc.Color().fromString(baseHex);
  const br = Math.round(baseCol.r * 255);
  const bg = Math.round(baseCol.g * 255);
  const bb = Math.round(baseCol.b * 255);

  const height = new Float32Array(size * size);
  const glossArr = new Float32Array(size * size);
  const img = dctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const seamY = y % 128 < 4 || y % 128 > 125;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const seamX = x % 128 < 3 || x % 128 > 126;
      const grain = fbm(x * 0.04, y * 0.015, seed, 3);
      const streak = fbm(x * 0.09, y * 0.008, seed + 17, 3);
      const micro = fbm(x * 0.16, y * 0.16, seed + 41, 2);

      // Edge chipping & subtle warm iron rust streaks near flange borders
      const edgeProx = Math.min(x % 128, 128 - (x % 128), y % 128, 128 - (y % 128));
      const rustMask = Math.max(0, Math.min(1, (streak - 0.56) * 2.8 + (edgeProx < 8 ? 0.22 : 0)));
      const chipMask = edgeProx < 6 && micro > 0.62 ? 1.0 : 0.0;

      // Subtle plate brushing + rivet bumps
      let h = 0.5 + (grain - 0.5) * 0.12 + (micro - 0.5) * 0.08;
      if (seamX || seamY) h -= 0.26;

      // Rivet heads spaced neatly beside plate seams
      const rx = ((x + 12) % 32) - 16;
      const ry = (y % 128) - 12;
      const ry2 = (y % 128) - 116;
      const dRivet = Math.min(Math.hypot(rx, ry), Math.hypot(rx, ry2));
      const isRivet = dRivet < 4.5 && (y % 128 < 22 || y % 128 > 106);
      if (isRivet) {
        h += (1 - dRivet / 4.5) * 0.36;
      }

      const shade = 0.8 + grain * 0.28 + (isRivet ? 0.2 : 0) - (seamX || seamY ? 0.28 : 0);
      let r = br * shade;
      let g = bg * shade;
      let b = bb * shade;

      // Blend warm rust
      r = r * (1 - rustMask * 0.48) + 116 * (rustMask * 0.48);
      g = g * (1 - rustMask * 0.48) + 56 * (rustMask * 0.48);
      b = b * (1 - rustMask * 0.48) + 32 * (rustMask * 0.48);

      // Bare shiny scratched steel highlight on chipped edges
      if (chipMask > 0.5 || isRivet) {
        r = r * 0.45 + 195 * 0.55;
        g = g * 0.45 + 204 * 0.55;
        b = b * 0.45 + 216 * 0.55;
      }

      height[idx] = Math.max(0, Math.min(1, h));
      glossArr[idx] = chipMask > 0.5 ? 0.84 : rustMask > 0.35 ? 0.22 : isRivet ? 0.72 : 0.46 + (micro - 0.5) * 0.16;

      data[idx * 4] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx * 4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx * 4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx * 4 + 3] = 255;
    }
  }
  dctx.putImageData(img, 0, 0);

  return {
    diffuse: makeCanvasTexture(device, dCan),
    normal: heightToNormalTexture(device, height, size, 3.8),
    gloss: makeCanvasTexture(device, makeGlossCanvasFromArray(size, glossArr))
  };
}

/**
 * Weathered painted industrial hazard / trim band with diagonal caution scuffs,
 * bolted seam dividers, and raw steel wear marks.
 */
export function makeHazardBandSet(
  device: pc.GraphicsDevice,
  accentHex: string,
  arenaId: ArenaId
): ProceduralPbrSet {
  const size = 256;
  const dCan = document.createElement("canvas");
  dCan.width = size;
  dCan.height = size;
  const dctx = dCan.getContext("2d")!;
  const acc = new pc.Color().fromString(accentHex);
  const ar = Math.round(acc.r * 255);
  const ag = Math.round(acc.g * 255);
  const ab = Math.round(acc.b * 255);

  const height = new Float32Array(size * size);
  const glossArr = new Float32Array(size * size);
  const img = dctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const borderTop = y < 18 || y > size - 19;
    const bevelLine = (y >= 18 && y < 24) || (y > size - 25 && y <= size - 19);
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const n = fbm(x * 0.05, y * 0.05, 303, 3);
      const scuff = fbm(x * 0.14, y * 0.08, 319, 2);
      const diag = Math.floor((x + y * 1.15) / 36) % 2 === 0;
      const isSteelEdge = borderTop || scuff > 0.72;

      let r = ar;
      let g = ag;
      let b = ab;
      let h = 0.56 + (n - 0.5) * 0.12;
      let gloss = arenaId === "neon_district" ? 0.74 : 0.48;

      if (arenaId === "foundry_pit" || arenaId === "dust_devil") {
        // Classic heavy-machinery caution band with weathered dark-charcoal chevrons
        if (!diag) {
          r = 34;
          g = 32;
          b = 30;
          gloss = 0.34;
          h -= 0.06;
        }
      } else if (!diag) {
        r *= 0.42;
        g *= 0.42;
        b *= 0.46;
        gloss = 0.36;
      }

      if (bevelLine) {
        r *= 0.52;
        g *= 0.52;
        b *= 0.56;
        h -= 0.22;
      } else if (isSteelEdge) {
        r = r * 0.42 + (borderTop ? 46 : 165) * 0.58;
        g = g * 0.42 + (borderTop ? 50 : 172) * 0.58;
        b = b * 0.42 + (borderTop ? 56 : 182) * 0.58;
        gloss = borderTop ? 0.55 : 0.78;
        h += borderTop ? 0.16 : -0.1;
      }

      const boltDist = Math.hypot((x % 64) - 32, y - 10);
      const boltDist2 = Math.hypot((x % 64) - 32, y - (size - 11));
      if (Math.min(boltDist, boltDist2) < 4.5) {
        r = 165;
        g = 172;
        b = 180;
        h += 0.34;
        gloss = 0.75;
      }

      const grime = 0.8 + n * 0.32;
      height[idx] = Math.max(0, Math.min(1, h));
      glossArr[idx] = gloss;
      data[idx * 4] = Math.max(0, Math.min(255, Math.round(r * grime)));
      data[idx * 4 + 1] = Math.max(0, Math.min(255, Math.round(g * grime)));
      data[idx * 4 + 2] = Math.max(0, Math.min(255, Math.round(b * grime)));
      data[idx * 4 + 3] = 255;
    }
  }
  dctx.putImageData(img, 0, 0);

  return {
    diffuse: makeCanvasTexture(device, dCan),
    normal: heightToNormalTexture(device, height, size, 4.2),
    gloss: makeCanvasTexture(device, makeGlossCanvasFromArray(size, glossArr))
  };
}

/**
 * Heavy corrugated steel armored shipping container / moving blast-barrier PBR set
 * (replaces the flat brown boxes seen in the arena mid-ring with crisp ridges,
 * corner frame bars, rust streaks, caution trim & specular highlights!).
 */
export function makeArmoredContainerSet(
  device: pc.GraphicsDevice,
  arenaId: ArenaId
): ProceduralPbrSet {
  const size = 256;
  const dCan = document.createElement("canvas");
  dCan.width = size;
  dCan.height = size;
  const dctx = dCan.getContext("2d")!;

  // Distinct grounded real-world steel container paint per biome
  const paint =
    arenaId === "dust_devil"
      ? [122, 86, 56]
      : arenaId === "frostbite"
        ? [68, 94, 114]
        : arenaId === "neon_district"
          ? [42, 54, 72]
          : [112, 50, 34];

  const height = new Float32Array(size * size);
  const glossArr = new Float32Array(size * size);
  const img = dctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const isFrameRail = y < 22 || y > size - 23;
    const isHazardStrip = y >= size - 48 && y < size - 28;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const isCornerPost = x < 20 || x > size - 21;
      const ribWave = Math.sin((x / 16) * Math.PI * 2);
      const ribProfile = Math.max(-1, Math.min(1, ribWave * 1.45));
      const rustN = fbm(x * 0.045, y * 0.018, 521, 4);
      const speck = fbm(x * 0.16, y * 0.16, 557, 2);

      let r = paint[0]!;
      let g = paint[1]!;
      let b = paint[2]!;
      let h = 0.5 + ribProfile * 0.34;
      let gloss = 0.42;

      if (isCornerPost || isFrameRail) {
        r = paint[0]! * 0.48 + 24;
        g = paint[1]! * 0.48 + 26;
        b = paint[2]! * 0.48 + 30;
        h = 0.86 + (speck - 0.5) * 0.06;
        gloss = 0.62;
        // Edge steel scrape highlight
        if (x === 20 || x === size - 21 || y === 22 || y === size - 23) {
          r = 192;
          g = 198;
          b = 208;
          gloss = 0.88;
        }
      } else if (isHazardStrip) {
        const stripe = Math.floor((x + y) / 18) % 2 === 0;
        r = stripe ? (arenaId === "neon_district" ? 56 : 232) : 28;
        g = stripe ? (arenaId === "neon_district" ? 210 : 148) : 26;
        b = stripe ? (arenaId === "neon_district" ? 245 : 38) : 24;
        gloss = 0.52;
      }

      // Real ambient self-shading inside vertical corrugation valleys
      const valleyAo = isCornerPost || isFrameRail ? 1.0 : 0.72 + (ribProfile * 0.5 + 0.5) * 0.38;
      // Rust blooms along bottom half & rib creases
      const rustBias = Math.max(0, (y / size - 0.45) * 0.7 + (ribProfile < -0.2 ? 0.25 : 0));
      const rustAmt = Math.max(0, Math.min(0.75, (rustN - 0.48 + rustBias * 0.4) * 1.9));
      r = r * valleyAo * (1 - rustAmt) + 92 * rustAmt;
      g = g * valleyAo * (1 - rustAmt) + 46 * rustAmt;
      b = b * valleyAo * (1 - rustAmt) + 28 * rustAmt;

      // Painted stencil specular steel rivets along posts
      if (isCornerPost && y % 32 > 12 && y % 32 < 18 && ((x > 7 && x < 13) || (x > size - 13 && x < size - 7))) {
        r = 196;
        g = 202;
        b = 212;
        h = 1.0;
        gloss = 0.86;
      }

      height[idx] = Math.max(0, Math.min(1, h));
      glossArr[idx] = isCornerPost || isFrameRail ? gloss : gloss * (1 - rustAmt * 0.65) + (ribProfile > 0.4 ? 0.14 : 0);

      data[idx * 4] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx * 4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx * 4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx * 4 + 3] = 255;
    }
  }
  dctx.putImageData(img, 0, 0);

  return {
    diffuse: makeCanvasTexture(device, dCan),
    normal: heightToNormalTexture(device, height, size, 5.4),
    gloss: makeCanvasTexture(device, makeGlossCanvasFromArray(size, glossArr))
  };
}

/**
 * Generates crisp metallic corrugated siding normal & gloss maps for distant
 * factory halls, ore sheds, and riveted smokestacks so sunlight paints sharp highlights.
 */
export function makeCorrugatedIndustrialNormals(
  device: pc.GraphicsDevice,
  ribs = 24
): { normal: pc.Texture; gloss: pc.Texture } {
  const size = 256;
  const height = new Float32Array(size * size);
  const glossArr = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const girt = y % 64 < 6;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const wave = Math.sin((x / size) * ribs * Math.PI * 2);
      const wear = fbm(x * 0.05, y * 0.02, 709, 3);
      height[idx] = girt ? 0.85 : 0.5 + wave * 0.34 + (wear - 0.5) * 0.1;
      glossArr[idx] = girt ? 0.62 : 0.36 + (wave * 0.5 + 0.5) * 0.24 - wear * 0.1;
    }
  }

  return {
    normal: heightToNormalTexture(device, height, size, 5.2),
    gloss: makeCanvasTexture(device, makeGlossCanvasFromArray(size, glossArr))
  };
}

/**
 * Glass curtain-wall panel normal + gloss maps for skyscrapers (crisp glossy glass panes
 * contrasted against matte aluminum mullions and spandrel bands!).
 */
export function makeSkyscraperCurtainNormals(
  device: pc.GraphicsDevice
): { normal: pc.Texture; gloss: pc.Texture } {
  const size = 256;
  const height = new Float32Array(size * size);
  const glossArr = new Float32Array(size * size);
  const cellW = size / 8;
  const cellH = size / 16;

  for (let y = 0; y < size; y++) {
    const fy = y % cellH;
    const isSpandrel = fy < 4;
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const fx = x % cellW;
      const isMullion = fx < 3 || fx > cellW - 2;
      const ripple = (valueNoise(x * 0.09, y * 0.09, 881) - 0.5) * 0.04;
      if (isMullion || isSpandrel) {
        height[idx] = 0.86;
        glossArr[idx] = 0.34;
      } else {
        height[idx] = 0.38 + ripple;
        glossArr[idx] = 0.92;
      }
    }
  }

  return {
    normal: heightToNormalTexture(device, height, size, 3.4),
    gloss: makeCanvasTexture(device, makeGlossCanvasFromArray(size, glossArr))
  };
}

/**
 * Stratified rocky canyon / alpine granite normal + specular gloss maps so distant
 * mountains and mesas catch crisp directional rim highlights and rock-crag shadows.
 */
export function makeTerrainRockNormals(
  device: pc.GraphicsDevice,
  stratified: boolean
): { normal: pc.Texture; gloss: pc.Texture } {
  const size = 256;
  const height = new Float32Array(size * size);
  const glossArr = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const coarse = fbm(x * 0.035, y * 0.035, stratified ? 929 : 947, 4);
      const fine = fbm(x * 0.14, y * 0.14, 967, 2);
      if (stratified) {
        const ledge = Math.sin((y * 0.12 + coarse * 3.5)) * 0.24;
        height[idx] = Math.max(0, Math.min(1, 0.5 + ledge + (coarse - 0.5) * 0.35 + (fine - 0.5) * 0.18));
        glossArr[idx] = 0.14 + fine * 0.12;
      } else {
        // Alpine snow sparkle micro-glint + sharp rock facets
        const glint = fine > 0.72 ? 0.58 : 0.26;
        height[idx] = Math.max(0, Math.min(1, 0.5 + (coarse - 0.5) * 0.5 + (fine - 0.5) * 0.26));
        glossArr[idx] = glint;
      }
    }
  }

  return {
    normal: heightToNormalTexture(device, height, size, stratified ? 6.0 : 5.4),
    gloss: makeCanvasTexture(device, makeGlossCanvasFromArray(size, glossArr))
  };
}

/**
 * Linear soft edge-contact AO gradient strip laid seamlessly where walls, bunkers,
 * and platform retaining walls meet the arena floor.
 */
export function makeLinearBaseAoTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 64;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, "rgba(0,0,0,0.82)");
  grad.addColorStop(0.28, "rgba(0,0,0,0.44)");
  grad.addColorStop(0.7, "rgba(0,0,0,0.12)");
  grad.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return makeCanvasTexture(device, canvas, false, false);
}
