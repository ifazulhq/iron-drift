import * as pc from "playcanvas";

function finishTex(
  device: pc.GraphicsDevice,
  canvas: HTMLCanvasElement,
  repeat = false,
  aniso = 4
): pc.Texture {
  const tex = new pc.Texture(device, {
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(canvas);
  tex.addressU = repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE;
  tex.anisotropy = aniso;
  return tex;
}

/**
 * Brushed concentric machined gunmetal steel turntable deck texture
 * with radial panel seams, countersunk bolts, subtle tire wear & outer bezel recess.
 */
export function makeTurntableDeckTexture(device: pc.GraphicsDevice): pc.Texture {
  const s = 1024;
  const c = s / 2;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;

  const base = ctx.createRadialGradient(c, c, 24, c, c, c);
  base.addColorStop(0.0, "#626973");
  base.addColorStop(0.45, "#4E545D");
  base.addColorStop(0.82, "#383D45");
  base.addColorStop(0.95, "#23272E");
  base.addColorStop(1.0, "#181B20");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);

  // Fine concentric spun-machined brushing rings
  for (let r = 18; r < c - 12; r += 3) {
    const shade = (Math.sin(r * 0.41) + Math.cos(r * 0.17)) * 0.5;
    ctx.strokeStyle = shade > 0 ? `rgba(255,255,255,${0.03 + shade * 0.04})` : `rgba(0,0,0,${0.04 - shade * 0.05})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft warm amber light reflection ring bleeding inward from perimeter LEDs
  const glow = ctx.createRadialGradient(c, c, c * 0.8, c, c, c * 0.96);
  glow.addColorStop(0.0, "rgba(255,152,48,0)");
  glow.addColorStop(0.7, "rgba(255,152,48,0.18)");
  glow.addColorStop(0.92, "rgba(255,176,72,0.34)");
  glow.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  // Subtle radial pie-segment expansion seams & rivets
  ctx.strokeStyle = "rgba(10,12,16,0.48)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(ang) * 90, c + Math.sin(ang) * 90);
    ctx.lineTo(c + Math.cos(ang) * (c - 30), c + Math.sin(ang) * (c - 30));
    ctx.stroke();
    ctx.fillStyle = "rgba(180,190,205,0.28)";
    for (const rr of [160, 290, 410]) {
      ctx.beginPath();
      ctx.arc(c + Math.cos(ang + 0.04) * rr, c + Math.sin(ang + 0.04) * rr, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Concentric inner brushed trim groove
  ctx.strokeStyle = "rgba(16,18,22,0.68)";
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(c, c, c * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(c, c, c * 0.625, 0, Math.PI * 2); ctx.stroke();

  // Subtle dark brushed tire contact scuff arcs
  ctx.strokeStyle = "rgba(14,16,20,0.22)";
  ctx.lineWidth = 26;
  ctx.beginPath(); ctx.arc(c, c, c * 0.42, 0.2, 2.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(c, c, c * 0.42, 3.4, 5.8); ctx.stroke();

  return finishTex(device, can, false, 8);
}

/**
 * Recessed warm-amber segmented LED turntable halo ring texture
 * (diffuse + emissive + soft alpha glow bleeding smoothly onto steel rim).
 */
export function makeTurntableGlowRingTexture(device: pc.GraphicsDevice): pc.Texture {
  const s = 1024;
  const c = s / 2;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;
  ctx.clearRect(0, 0, s, s);

  const segs = 28;
  const ringR = c * 0.905;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2 + 0.025;
    const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.025;

    // Wide soft orange optical glow halo
    ctx.strokeStyle = "rgba(255, 130, 28, 0.42)";
    ctx.lineWidth = 34;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(c, c, ringR, a0, a1); ctx.stroke();

    // Rich amber diffuser bar
    ctx.strokeStyle = "rgba(255, 178, 66, 0.92)";
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(c, c, ringR, a0, a1); ctx.stroke();

    // Thin hot golden-white filament core
    ctx.strokeStyle = "rgba(255, 240, 198, 0.98)";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(c, c, ringR, a0 + 0.015, a1 - 0.015); ctx.stroke();
  }

  return finishTex(device, can, false, 8);
}

/**
 * Realistic dark perforated pegboard wall texture with warm overhead LED light wash
 * and crisp silhouetted wrenches, screwdrivers, ratchets, pliers & hammers.
 */
export function makePegboardTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 1024;
  const h = 512;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;

  // Dark steel backing with warm top LED strip wash
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, "#46423E");
  bg.addColorStop(0.22, "#24272D");
  bg.addColorStop(1.0, "#111318");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic frame border
  ctx.strokeStyle = "#3A3F48";
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);

  // Perforated peg holes grid
  ctx.fillStyle = "rgba(0,0,0,0.52)";
  for (let y = 26; y < h - 20; y += 22) {
    for (let x = 26; x < w - 20; x += 22) {
      ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Row 1: 12 graduated chrome combination wrenches
  for (let i = 0; i < 12; i++) {
    const x = 68 + i * 44;
    const len = 168 - i * 8;
    const grad = ctx.createLinearGradient(x - 6, 0, x + 6, 0);
    grad.addColorStop(0, "#6E7682"); grad.addColorStop(0.5, "#DCE2EA"); grad.addColorStop(1, "#5B626D");
    ctx.fillStyle = grad;
    ctx.fillRect(x - 5, 62, 10, len);
    // Open-end head + box-end ring
    ctx.beginPath(); ctx.arc(x, 62, 12 - i * 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, 62 + len, 10 - i * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#181B20";
    ctx.beginPath(); ctx.arc(x, 62, 5.5 - i * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 3.5, 62 + len, 7, 10);
  }

  // Row 2: 7 color-handled screwdrivers & socket drivers
  const handles = ["#B82424", "#D49B2A", "#B82424", "#2D6B8C", "#B82424", "#D49B2A", "#2D6B8C"];
  for (let i = 0; i < handles.length; i++) {
    const x = 630 + i * 52;
    ctx.fillStyle = handles[i]!;
    ctx.fillRect(x - 8, 66, 16, 62);
    ctx.fillStyle = "#C8D0DA";
    ctx.fillRect(x - 2.5, 128, 5, 92 + (i % 3) * 18);
  }

  // Lower row: hammers, pliers, T-handles, torque wrench, level & caliper
  const lowerTools: ReadonlyArray<[number, number, number, number, string]> = [
    [92, 290, 22, 150, "#9E5E2E"], [192, 286, 14, 156, "#C4CCD6"],
    [262, 298, 12, 134, "#D0D7DF"], [332, 310, 48, 14, "#B82424"],
    [432, 296, 18, 142, "#C4CCD6"], [548, 292, 14, 152, "#D49B2A"],
    [662, 298, 28, 138, "#7F8792"], [782, 310, 12, 132, "#C8D0DA"],
    [880, 304, 16, 142, "#B82424"]
  ];
  for (const [x, y, tw, th, col] of lowerTools) {
    ctx.fillStyle = col;
    ctx.fillRect(x - tw / 2, y, tw, th);
    if (tw === 22 && th === 150) {
      // Hammer head
      ctx.fillStyle = "#A8B0BC";
      ctx.fillRect(x - 38, y - 10, 76, 26);
    }
  }

  // Subtle horizontal warm LED glow bar along top edge
  const led = ctx.createLinearGradient(0, 0, 0, 68);
  led.addColorStop(0, "rgba(255,235,195,0.65)");
  led.addColorStop(1, "rgba(255,220,165,0)");
  ctx.fillStyle = led;
  ctx.fillRect(10, 8, w - 20, 60);

  return finishTex(device, can, false, 4);
}

/**
 * Glossy crimson-red multi-drawer rolling steel tool cabinet face texture.
 */
export function makeToolChestTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 512;
  const h = 512;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;

  ctx.fillStyle = "#8C1919";
  ctx.fillRect(0, 0, w, h);

  // Outer cabinet sheen & border shadow
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, "rgba(255,255,255,0.12)");
  sheen.addColorStop(0.5, "rgba(0,0,0,0)");
  sheen.addColorStop(1, "rgba(0,0,0,0.34)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  const drawers = 6;
  const heights = [52, 52, 64, 64, 82, 118];
  let y = 26;
  for (let i = 0; i < drawers; i++) {
    const dh = heights[i]!;
    ctx.fillStyle = "#6E1212";
    ctx.fillRect(24, y, w - 48, dh);
    ctx.fillStyle = "#A32121";
    ctx.fillRect(28, y + 4, w - 56, dh - 8);
    // Anodized chrome horizontal drawer pull bar
    const pull = ctx.createLinearGradient(0, y + 10, 0, y + 26);
    pull.addColorStop(0, "#E4E8EE");
    pull.addColorStop(0.5, "#9AA2AE");
    pull.addColorStop(1, "#40464E");
    ctx.fillStyle = pull;
    ctx.fillRect(42, y + 12, w - 84, 12);
    // Top seam shadow
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(24, y + dh - 3, w - 48, 3);
    y += dh + 10;
  }

  // Brass cylinder lock
  ctx.fillStyle = "#D4D8DE";
  ctx.beginPath(); ctx.arc(w - 58, 16, 6, 0, Math.PI * 2); ctx.fill();

  return finishTex(device, can, false, 4);
}

/**
 * Weathered corrugated kraft cardboard shipping crate texture with packing tape & labels.
 */
export function makeCardboardBoxTexture(device: pc.GraphicsDevice): pc.Texture {
  const s = 512;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;

  ctx.fillStyle = "#8C6E49";
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.03)";
    ctx.fillRect(0, y, s, 3);
  }
  // Brown reinforced packing tape band
  ctx.fillStyle = "rgba(110,78,42,0.85)";
  ctx.fillRect(0, 224, s, 56);
  ctx.fillRect(228, 0, 56, s);
  // White shipping barcode label
  ctx.fillStyle = "#E6E2D8";
  ctx.fillRect(62, 64, 138, 92);
  ctx.fillStyle = "#1E1E1E";
  for (let bx = 76; bx < 186; bx += 6) {
    ctx.fillRect(bx, 108, (bx % 12 === 0 ? 3 : 2), 34);
  }
  ctx.font = "700 18px 'Inter', sans-serif";
  ctx.fillText("ID-BAY01", 74, 92);
  // Stencil handling icons
  ctx.strokeStyle = "rgba(28,22,16,0.65)";
  ctx.lineWidth = 4;
  ctx.strokeRect(334, 344, 120, 110);
  ctx.font = "800 22px 'Barlow Condensed', sans-serif";
  ctx.fillStyle = "rgba(28,22,16,0.72)";
  ctx.fillText("FRAGILE", 358, 405);

  return finishTex(device, can, false, 4);
}

/**
 * Ribbed painted industrial steel oil drum texture with subtle grime & hazard stencil.
 */
export function makeOilDrumTexture(
  device: pc.GraphicsDevice,
  baseHex: string,
  stripeHex: string
): pc.Texture {
  const s = 512;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);

  // Subtle vertical grime & oily drip streaks
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0.0, "rgba(0,0,0,0.42)");
  g.addColorStop(0.18, "rgba(255,255,255,0.08)");
  g.addColorStop(0.82, "rgba(0,0,0,0.12)");
  g.addColorStop(1.0, "rgba(0,0,0,0.55)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Horizontal center stencil band + rolling chime ribs
  ctx.fillStyle = stripeHex;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, 198, s, 96);
  ctx.globalAlpha = 1;
  for (const ry of [14, 168, 336, 496]) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, ry - 4, s, 8);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(0, ry + 4, s, 4);
  }
  return finishTex(device, can, true, 4);
}

/**
 * Crisp 10-spoke machined silver alloy wheel rim face with recessed dark barrel & lug bolts.
 */
export function makeAlloyWheelTexture(device: pc.GraphicsDevice): pc.Texture {
  const s = 256;
  const c = s / 2;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = "#16191F";
  ctx.fillRect(0, 0, s, s);

  // Recessed brake rotor + subtle red caliper flash behind spokes
  ctx.fillStyle = "#3E434B";
  ctx.beginPath(); ctx.arc(c, c, 84, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#B82028";
  ctx.beginPath(); ctx.arc(c, c, 74, -0.5, 0.7); ctx.arc(c, c, 44, 0.7, -0.5, true); ctx.closePath(); ctx.fill();

  // Outer machined alloy barrel lip
  ctx.strokeStyle = "#CBD2DC";
  ctx.lineWidth = 18;
  ctx.beginPath(); ctx.arc(c, c, 108, 0, Math.PI * 2); ctx.stroke();

  // 10 sharp twin-spoke alloy arms
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? "#DCE2EC" : "#9AA2AE";
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 28, c + Math.sin(a) * 28);
    ctx.lineTo(c + Math.cos(a) * 104, c + Math.sin(a) * 104);
    ctx.stroke();
  }
  // Center cap & 5 chrome lug nuts
  ctx.fillStyle = "#1E222A";
  ctx.beginPath(); ctx.arc(c, c, 32, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#DCE2EC";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(c + Math.cos(a) * 20, c + Math.sin(a) * 20, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  return finishTex(device, can, false, 4);
}

/**
 * Beveled 2×3 reflector housing LED work-light diffuser grid texture.
 */
export function makeLedWorklightTexture(device: pc.GraphicsDevice): pc.Texture {
  const s = 256;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = "#14161B";
  ctx.fillRect(0, 0, s, s);
  const cw = 72;
  const ch = 104;
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 3; col++) {
      const x = 14 + col * 80;
      const y = 16 + r * 116;
      const g = ctx.createRadialGradient(x + cw / 2, y + ch / 2, 4, x + cw / 2, y + ch / 2, 54);
      g.addColorStop(0.0, "#FFFFFF");
      g.addColorStop(0.45, "#FFF0D2");
      g.addColorStop(0.85, "#E8BA78");
      g.addColorStop(1.0, "#3B3126");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = "#2E323A";
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, cw, ch);
    }
  }
  return finishTex(device, can, false, 4);
}

/**
 * Silky soft radial-edge daylight shaft gradient (no hard polygon edge lines!).
 */
export function makeSoftGodRayTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 256;
  const h = 512;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);

  const vert = ctx.createLinearGradient(0, 0, 0, h);
  vert.addColorStop(0.0, "rgba(180,215,255,0)");
  vert.addColorStop(0.14, "rgba(185,220,255,0.42)");
  vert.addColorStop(0.65, "rgba(175,210,255,0.14)");
  vert.addColorStop(1.0, "rgba(175,210,255,0)");
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, w, h);

  // Soft horizontal edge mask so shafts blend seamlessly into workshop dust
  ctx.globalCompositeOperation = "destination-in";
  const horiz = ctx.createLinearGradient(0, 0, w, 0);
  horiz.addColorStop(0.0, "rgba(0,0,0,0)");
  horiz.addColorStop(0.28, "rgba(0,0,0,1)");
  horiz.addColorStop(0.72, "rgba(0,0,0,1)");
  horiz.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";

  return finishTex(device, can, false, 4);
}

/**
 * Weathered industrial painted yellow steel lift column texture
 * (bevel shadows, rivets, oil/scuff chips, and subtle vertical hazard caution label).
 */
export function makeLiftSteelTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 128;
  const h = 512;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, "#755210");
  g.addColorStop(0.22, "#CFA02A");
  g.addColorStop(0.55, "#B88A1E");
  g.addColorStop(0.84, "#9A7014");
  g.addColorStop(1.0, "#5E410C");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Inner channel crease shadow
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.fillRect(w * 0.44, 0, 12, h);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(w * 0.44 + 12, 0, 4, h);

  // Lower oil/kick grime wash
  const grime = ctx.createLinearGradient(0, h * 0.65, 0, h);
  grime.addColorStop(0, "rgba(0,0,0,0)");
  grime.addColorStop(1, "rgba(18,16,14,0.72)");
  ctx.fillStyle = grime;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  // Rivets & subtle caution plaque
  ctx.fillStyle = "rgba(30,24,18,0.65)";
  for (let y = 32; y < h - 24; y += 54) {
    ctx.beginPath(); ctx.arc(16, y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w - 16, y, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#14161A";
  ctx.fillRect(22, 168, w - 44, 68);
  ctx.fillStyle = "#E8B028";
  ctx.fillRect(26, 172, w - 52, 18);
  ctx.font = "800 14px 'Barlow Condensed', sans-serif";
  ctx.fillStyle = "#14161A";
  ctx.textAlign = "center";
  ctx.fillText("MAX 4T", w / 2, 186);

  return finishTex(device, can, false, 4);
}

/**
 * Soft radial ground contact ambient-occlusion shadow pad for workshop props.
 */
export function makeSoftContactAoTexture(device: pc.GraphicsDevice): pc.Texture {
  const s = 128;
  const can = document.createElement("canvas");
  can.width = s;
  can.height = s;
  const ctx = can.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0.0, "rgba(0,0,0,0.86)");
  g.addColorStop(0.5, "rgba(0,0,0,0.52)");
  g.addColorStop(0.82, "rgba(0,0,0,0.16)");
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return finishTex(device, can, false, 2);
}

/**
 * Directional gradient wall-to-floor ambient-occlusion strip anchoring brick/steel walls cleanly.
 */
export function makeWallBaseAoTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 64;
  const h = 128;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, "rgba(0,0,0,0.78)");
  g.addColorStop(0.35, "rgba(0,0,0,0.42)");
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return finishTex(device, can, false, 2);
}
