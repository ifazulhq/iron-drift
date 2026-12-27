import * as pc from "playcanvas";
import type { ControlSettings } from "@iron-drift/ui";
import {
  COLOR_PALETTE,
  getVehicleConfig,
  type VehicleLoadout
} from "@iron-drift/shared";
import { VehicleVisual } from "../vehicles/VehicleVisual";
import { AssetLoader } from "../assets/AssetLoader";
import {
  applyRenderPipelinePreset,
  createHdrCameraFrame,
  destroyHdrCameraFrame,
  loadAndGenerateEnvAtlas,
  setEnvironmentAtlas
} from "../rendering/RenderPipeline";
import {
  bindVisualLevelHotkeys,
  getInitialVisualFeatures,
  isVisualFeatureEnabled,
  type VisualFeatureState
} from "../rendering/VisualFeatures";
import { GarageInstancedArchitecture } from "../arena/InstancedArchitecture";
import { attachWorldPbrShader } from "../rendering/WorldPbrShaders";
import {
  BASELINE_GARAGE_LIGHTING,
  HERO_GARAGE_LIGHTING,
  applyLightingProfile
} from "../rendering/HeroLighting";
import { PlanarReflectionSystem } from "../rendering/PlanarReflection";

export type GarageCameraPreset = "hero" | "front" | "side" | "rear" | "interior" | "top";

interface CameraPose {
  yaw: number;
  pitch: number;
  dist: number;
  lookY: number;
}

const CAMERA_PRESETS: Readonly<Record<GarageCameraPreset, CameraPose>> = {
  hero: { yaw: 34, pitch: 13, dist: 8.1, lookY: 0.95 },
  front: { yaw: 0, pitch: 9, dist: 7.0, lookY: 0.85 },
  side: { yaw: 90, pitch: 8, dist: 7.5, lookY: 0.92 },
  rear: { yaw: 180, pitch: 12, dist: 7.3, lookY: 0.95 },
  interior: { yaw: 58, pitch: 16, dist: 4.15, lookY: 1.08 },
  top: { yaw: 28, pitch: 44, dist: 9.8, lookY: 0.65 }
};

function makeMat(
  hex: string,
  metalness: number,
  gloss: number,
  emissiveHex?: string,
  emissiveIntensity = 0
): pc.StandardMaterial {
  const m = new pc.StandardMaterial();
  m.diffuse = new pc.Color().fromString(hex);
  m.metalness = metalness;
  m.gloss = gloss;
  m.useMetalness = true;
  if (emissiveHex) {
    m.emissive = new pc.Color().fromString(emissiveHex);
    m.emissiveIntensity = emissiveIntensity;
  }
  m.update();
  return m;
}

function makeGaragePosterTexture(
  device: pc.GraphicsDevice,
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  kind: "blueprint" | "track" | "engine"
): pc.Texture {
  const can = document.createElement("canvas");
  can.width = 512;
  can.height = 320;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 320);

  if (kind === "blueprint") {
    ctx.strokeStyle = "rgba(120,195,255,0.16)";
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 320); ctx.stroke();
    }
    for (let y = 0; y < 320; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    // Stylized chassis technical side-profile schematic
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(76, 196); ctx.lineTo(132, 160); ctx.lineTo(222, 118);
    ctx.lineTo(342, 118); ctx.lineTo(418, 164); ctx.lineTo(436, 196); ctx.closePath();
    ctx.stroke();
    ctx.beginPath(); ctx.arc(154, 200, 32, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(364, 200, 32, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === "track") {
    // Octagonal Foundry Pit aerial layout graphic
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 14;
    ctx.strokeRect(130, 64, 252, 192);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(256, 160, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.beginPath(); ctx.arc(256, 160, 18, 0, Math.PI * 2); ctx.fill();
  } else {
    // Stylized dyno / torque curve graphic
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    for (let y = 80; y <= 240; y += 40) {
      ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(456, y); ctx.stroke();
    }
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(64, 232); ctx.bezierCurveTo(180, 210, 240, 110, 444, 86);
    ctx.stroke();
    ctx.strokeStyle = "#39B9D8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 216); ctx.bezierCurveTo(210, 160, 310, 130, 444, 152);
    ctx.stroke();
  }

  ctx.strokeStyle = "#2E353D";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 310);
  ctx.fillStyle = "#F0F2F4";
  ctx.font = "800 28px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  ctx.fillText(title, 26, 44);
  ctx.fillStyle = accentHex;
  ctx.font = "700 14px 'Inter', system-ui, sans-serif";
  ctx.fillText(subtitle, 26, 294);

  const tex = new pc.Texture(device, {
    width: 512,
    height: 320,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(can);
  return tex;
}

function makeExteriorVistaTexture(device: pc.GraphicsDevice): pc.Texture {
  const w = 1024;
  const h = 512;
  const can = document.createElement("canvas");
  can.width = w;
  can.height = h;
  const ctx = can.getContext("2d")!;

  // Bright crisp sunlit sky outside the garage bay door
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0.0, "#3D72B0");
  sky.addColorStop(0.55, "#8EB8E0");
  sky.addColorStop(1.0, "#F0D5B2");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.64);

  // Soft sunlit cumulus clouds
  ctx.fillStyle = "rgba(255,250,240,0.72)";
  const clouds: ReadonlyArray<[number, number, number, number]> = [
    [180, 96, 120, 32], [240, 82, 85, 28], [520, 118, 160, 36],
    [590, 98, 92, 30], [820, 86, 130, 34]
  ];
  for (const [cx, cy, rx, ry] of clouds) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Distant sunlit desert/mountain ridge silhouette
  ctx.fillStyle = "#6C7582";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(90, h * 0.48); ctx.lineTo(190, h * 0.54); ctx.lineTo(310, h * 0.42);
  ctx.lineTo(430, h * 0.52); ctx.lineTo(540, h * 0.46); ctx.lineTo(680, h * 0.39);
  ctx.lineTo(810, h * 0.5); ctx.lineTo(930, h * 0.44); ctx.lineTo(1024, h * 0.54);
  ctx.lineTo(1024, h * 0.65); ctx.lineTo(0, h * 0.65); ctx.closePath();
  ctx.fill();

  // Closer warm foothills / industrial yard horizon
  ctx.fillStyle = "#8C7B68";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.64);
  ctx.lineTo(160, h * 0.56); ctx.lineTo(360, h * 0.6); ctx.lineTo(580, h * 0.54);
  ctx.lineTo(790, h * 0.59); ctx.lineTo(1024, h * 0.55);
  ctx.lineTo(1024, h * 0.68); ctx.lineTo(0, h * 0.68); ctx.closePath();
  ctx.fill();

  // Sunlit exterior concrete/asphalt apron below horizon
  const road = ctx.createLinearGradient(0, h * 0.64, 0, h);
  road.addColorStop(0.0, "#7C7974");
  road.addColorStop(1.0, "#4B4A48");
  ctx.fillStyle = road;
  ctx.fillRect(0, h * 0.64, w, h * 0.36);

  // Subtle painted runway stripe
  ctx.fillStyle = "rgba(232,175,62,0.8)";
  ctx.fillRect(496, h * 0.66, 32, h * 0.34);

  const tex = new pc.Texture(device, {
    width: w,
    height: h,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true
  });
  tex.setSource(can);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_CLAMP_TO_EDGE;
  return tex;
}

function makeGarageSignTexture(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#171A1E";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle brushed steel border & industrial accent bar
    ctx.strokeStyle = "#E87532";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    ctx.fillStyle = "#E87532";
    ctx.fillRect(42, 48, 12, 160);

    ctx.fillStyle = "#F2F2EF";
    ctx.font = "800 108px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("IRON DRIFT GARAGE", 76, 108);

    ctx.fillStyle = "#969DA3";
    ctx.font = "700 36px 'Inter', system-ui, sans-serif";
    ctx.fillText("BAY 01  ·  CUSTOM COMBAT FABRICATION", 78, 182);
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
 * Enclosed 3D automotive workshop & showroom powering Home, Garage, and Loadout.
 * Uses real CC0 Poly Haven PBR textures (brushed concrete, corrugated iron, brick, metal plate)
 * and the CC0 auto_service HDRI envAtlas + skybox backdrop visible through the half-open bay door.
 */
export class GarageScene {
  private readonly app: pc.Application;
  private readonly canvas: HTMLCanvasElement;
  private readonly assetLoader: AssetLoader;
  private readonly camera: pc.Entity;
  private readonly cameraFrame: pc.CameraFrame | null;
  private readonly planarReflection: PlanarReflectionSystem | null;
  private visualFeatures: VisualFeatureState = getInitialVisualFeatures();
  private lastGraphicsPreset: ControlSettings["graphicsPreset"] = "high";
  private readonly unbindVisualHotkeys: () => void;
  private readonly keyLight: pc.LightComponent;
  private readonly rimLight: pc.LightComponent | null;
  private readonly instancedArch: GarageInstancedArchitecture;
  private readonly worldPbrSetters: Array<(enabled: boolean) => void> = [];
  private readonly turntable: pc.Entity;
  private readonly materials: pc.StandardMaterial[] = [];
  private readonly meshes: pc.Mesh[] = [];
  private readonly ownedTextures: pc.Texture[] = [];
  private envAtlasTex: pc.Texture | null = null;
  private skyboxTex: pc.Texture | null = null;
  private destroyed = false;

  private vehicleVisual: VehicleVisual | null = null;
  private currentLoadout: VehicleLoadout;
  private exhaustPreview = false;

  private orbitYawDeg = CAMERA_PRESETS.hero.yaw;
  private orbitPitchDeg = CAMERA_PRESETS.hero.pitch;
  private orbitDist = CAMERA_PRESETS.hero.dist;
  private lookAtY = CAMERA_PRESETS.hero.lookY;

  private targetPose: CameraPose | null = null;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private idleTimer = 0;

  private readonly onResize: () => void;
  private readonly onPointerDown: (e: PointerEvent) => void;
  private readonly onPointerMove: (e: PointerEvent) => void;
  private readonly onPointerUp: () => void;
  private readonly onWheel: (e: WheelEvent) => void;

  constructor(canvas: HTMLCanvasElement, initialLoadout: VehicleLoadout) {
    this.currentLoadout = { ...initialLoadout };

    const app = new pc.Application(canvas, {
      graphicsDeviceOptions: {
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preferWebGpu: false
      }
    });
    this.app = app;
    this.canvas = canvas;
    this.assetLoader = new AssetLoader(app);

    app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(pc.RESOLUTION_AUTO);

    // Warm industrial ambient base + subtle workshop depth fog
    app.scene.ambientLight = new pc.Color(0.28, 0.29, 0.31);
    app.scene.fog.type = pc.FOG_EXP2;
    app.scene.fog.color.set(0.08, 0.085, 0.095);
    app.scene.fog.density = 0.015;

    this.camera = new pc.Entity("garage-camera");
    this.camera.addComponent("camera", {
      clearColor: new pc.Color().fromString(COLOR_PALETTE.background),
      fov: 46,
      nearClip: 0.15,
      farClip: 120
    });
    app.root.addChild(this.camera);

    // Core PBR workshop materials (textures bound asynchronously once loaded)
    const floorMat = makeMat("#8A8D90", 0.08, 0.35);
    const brickMat = makeMat("#B59E92", 0.04, 0.18);
    const corrugatedMat = makeMat("#6F7A72", 0.55, 0.35);
    const turntableMat = makeMat("#5A6068", 0.78, 0.52);
    const darkSteelMat = makeMat("#1F2429", 0.85, 0.55);
    const toolRedMat = makeMat("#9E251F", 0.62, 0.68);
    const hazardYellowMat = makeMat("#D49B2A", 0.25, 0.45);
    const rubberMat = makeMat("#16181B", 0.05, 0.16);
    const oliveDrumMat = makeMat("#374A36", 0.58, 0.42);
    const orangeBar = makeMat(COLOR_PALETTE.primary, 0.1, 0.8, COLOR_PALETTE.primary, 1.8);
    const warmLightMat = makeMat("#FFF0D8", 0.1, 0.9, "#FFE3B8", 3.0);
    const coolLightMat = makeMat("#CFEFFF", 0.1, 0.9, "#A6E4FF", 2.2);
    const glassBayMat = makeMat("#202B33", 0.9, 0.92);
    this.materials.push(
      floorMat,
      brickMat,
      corrugatedMat,
      turntableMat,
      darkSteelMat,
      toolRedMat,
      hazardYellowMat,
      rubberMat,
      oliveDrumMat,
      orangeBar,
      warmLightMat,
      coolLightMat,
      glassBayMat
    );

    const addBox = (
      name: string,
      mat: pc.StandardMaterial,
      px: number,
      py: number,
      pz: number,
      sx: number,
      sy: number,
      sz: number,
      rx = 0,
      ry = 0,
      rz = 0,
      castShadows = false,
      receiveShadows = true
    ): pc.Entity => {
      const e = new pc.Entity(name);
      e.addComponent("render", { type: "box", material: mat, castShadows, receiveShadows });
      e.setPosition(px, py, pz);
      e.setLocalScale(sx, sy, sz);
      if (rx || ry || rz) e.setEulerAngles(rx, ry, rz);
      app.root.addChild(e);
      return e;
    };

    // ----- Workshop Floor -----
    const floor = new pc.Entity("garage-floor");
    floor.addComponent("render", {
      type: "plane",
      material: floorMat,
      castShadows: false,
      receiveShadows: true
    });
    floor.setLocalScale(34, 1, 30);
    app.root.addChild(floor);

    // Painted safety perimeter box around hero turntable
    addBox("bay-line-n", hazardYellowMat, 0, 0.012, -5.2, 10.6, 0.02, 0.14);
    addBox("bay-line-s", hazardYellowMat, 0, 0.012, 5.2, 10.6, 0.02, 0.14);
    addBox("bay-line-w", hazardYellowMat, -5.2, 0.012, 0, 0.14, 0.02, 10.5);
    addBox("bay-line-e", hazardYellowMat, 5.2, 0.012, 0, 0.14, 0.02, 10.5);

    // ----- High-segment Smooth Turntable + Razor-thin Rim Ring (Fixes torus pancake bug!) -----
    this.turntable = new pc.Entity("garage-turntable");
    app.root.addChild(this.turntable);

    const deckMesh = pc.createCylinder(app.graphicsDevice, {
      radius: 4.15,
      height: 0.24,
      capSegments: 64
    });
    this.meshes.push(deckMesh);
    const deck = new pc.Entity("turntable-deck");
    deck.addComponent("render", {
      meshInstances: [new pc.MeshInstance(deckMesh, turntableMat)],
      castShadows: true,
      receiveShadows: true
    });
    deck.setPosition(0, 0.12, 0);
    this.turntable.addChild(deck);

    const rimMesh = pc.createTorus(app.graphicsDevice, {
      tubeRadius: 0.042,
      ringRadius: 4.12,
      segments: 64,
      sides: 16
    });
    this.meshes.push(rimMesh);
    const ring = new pc.Entity("turntable-ring");
    ring.addComponent("render", {
      meshInstances: [new pc.MeshInstance(rimMesh, orangeBar)],
      castShadows: false,
      receiveShadows: false
    });
    ring.setPosition(0, 0.24, 0);
    this.turntable.addChild(ring);

    // ----- Enclosed Workshop Walls & Half-Open Roll-Up Bay Door -----
    // Back brick wall split around a 7.2m wide open roll-up bay door so HDRI daylight pours in
    addBox("wall-back-left", brickMat, -9.8, 4.2, -13.0, 12.4, 8.4, 0.6);
    addBox("wall-back-right", brickMat, 9.8, 4.2, -13.0, 12.4, 8.4, 0.6);
    addBox("wall-back-header", brickMat, 0, 6.55, -13.0, 7.6, 3.7, 0.6);
    // Steel bay door frame & slatted half-open roller shutter
    addBox("door-frame-l", darkSteelMat, -3.7, 2.4, -12.85, 0.28, 4.8, 0.45);
    addBox("door-frame-r", darkSteelMat, 3.7, 2.4, -12.85, 0.28, 4.8, 0.45);
    addBox("door-frame-top", darkSteelMat, 0, 4.85, -12.85, 7.6, 0.3, 0.45);
    addBox("door-shutter", corrugatedMat, 0, 4.15, -12.88, 7.1, 1.35, 0.14);

    // Side & front corrugated metal walls
    addBox("wall-left", corrugatedMat, -15.6, 4.2, 0, 0.5, 8.4, 27);
    addBox("wall-right", corrugatedMat, 15.6, 4.2, 0, 0.5, 8.4, 27);
    addBox("wall-front", corrugatedMat, 0, 4.2, 13.5, 32, 8.4, 0.5);

    // Ceiling & overhead steel trusses + HVAC duct
    addBox("ceiling", darkSteelMat, 0, 8.4, 0, 32, 0.4, 27.5);
    for (let z = -10; z <= 10; z += 5) {
      addBox(`truss-${z}`, darkSteelMat, 0, 7.65, z, 31.2, 0.42, 0.38);
      addBox(`col-l-${z}`, darkSteelMat, -15.05, 4.1, z, 0.55, 8.2, 0.55);
      addBox(`col-r-${z}`, darkSteelMat, 15.05, 4.1, z, 0.55, 8.2, 0.55);
    }
    addBox("hvac-duct", turntableMat, -8.5, 6.9, -2, 1.15, 0.85, 22);

    // ----- Original Workshop Banner Sign ("IRON DRIFT GARAGE · BAY 01") -----
    const signTex = makeGarageSignTexture(app.graphicsDevice);
    this.ownedTextures.push(signTex);
    const signMat = new pc.StandardMaterial();
    signMat.diffuseMap = signTex;
    signMat.emissiveMap = signTex;
    signMat.emissiveIntensity = 0.25;
    signMat.metalness = 0.25;
    signMat.gloss = 0.4;
    signMat.useMetalness = true;
    signMat.update();
    this.materials.push(signMat);
    addBox("garage-sign", signMat, 0, 6.25, -12.66, 7.2, 1.55, 0.08);

    // ----- Overhead LED Strip Fixtures & Pendant Bay Lamps -----
    addBox("led-bar-center-a", warmLightMat, -2.5, 7.28, 1.6, 5.2, 0.12, 0.28);
    addBox("led-bar-center-b", warmLightMat, 2.5, 7.28, 1.6, 5.2, 0.12, 0.28);
    addBox("led-bar-rear", coolLightMat, 0, 7.28, -5.2, 9.6, 0.12, 0.26);

    // ----- Sunlit Exterior Apron & Horizon Vista Outside the Roll-Up Bay Door -----
    const vistaTex = makeExteriorVistaTexture(app.graphicsDevice);
    this.ownedTextures.push(vistaTex);
    const vistaMat = new pc.StandardMaterial();
    vistaMat.diffuse = new pc.Color(0, 0, 0);
    vistaMat.emissiveMap = vistaTex;
    vistaMat.emissive = new pc.Color(1, 1, 1);
    vistaMat.emissiveIntensity = 1.25;
    vistaMat.useLighting = false;
    vistaMat.update();

    const exteriorRoadMat = makeMat("#565759", 0.05, 0.25);
    const alloyMat = makeMat("#BCC3CA", 0.92, 0.78);
    const tankTealMat = makeMat("#1D6C78", 0.55, 0.58);
    const tankGreenMat = makeMat("#2A6B40", 0.55, 0.58);
    const brassMat = makeMat("#C89B3C", 0.92, 0.72);
    const ledWhiteMat = makeMat("#FFFFFF", 0.1, 0.9, "#FFF6E6", 6.2);
    const boxCardMat = makeMat("#8A6E4D", 0.02, 0.16);
    const blueScreenMat = makeMat("#0D1C2E", 0.2, 0.8, "#39B9D8", 1.8);
    const posterBlueTex = makeGaragePosterTexture(app.graphicsDevice, "CHASSIS SPEC · MK-IV", "IRON DRIFT ENGINEERING", "#102338", "#39B9D8", "blueprint");
    const posterTrackTex = makeGaragePosterTexture(app.graphicsDevice, "FOUNDRY PIT CIRCUIT", "140M OCTAGONAL ARENA", "#181B20", "#E87532", "track");
    const posterDynoTex = makeGaragePosterTexture(app.graphicsDevice, "DYNO TELEMETRY", "TORQUE / BOOST CURVE", "#14181D", "#F4B942", "engine");
    this.ownedTextures.push(posterBlueTex, posterTrackTex, posterDynoTex);

    const makePosterMat = (tex: pc.Texture): pc.StandardMaterial => {
      const pm = new pc.StandardMaterial();
      pm.diffuseMap = tex;
      pm.emissiveMap = tex;
      pm.emissiveIntensity = 0.22;
      pm.metalness = 0.15;
      pm.gloss = 0.42;
      pm.useMetalness = true;
      pm.update();
      return pm;
    };
    const posterBlueMat = makePosterMat(posterBlueTex);
    const posterTrackMat = makePosterMat(posterTrackTex);
    const posterDynoMat = makePosterMat(posterDynoTex);
    this.materials.push(
      vistaMat,
      exteriorRoadMat,
      alloyMat,
      tankTealMat,
      tankGreenMat,
      brassMat,
      ledWhiteMat,
      boxCardMat,
      blueScreenMat,
      posterBlueMat,
      posterTrackMat,
      posterDynoMat
    );

    // Exterior asphalt tarmac apron extending beyond bay door + crisp daylight vista backdrop
    addBox("ext-apron", exteriorRoadMat, 0, -0.02, -26, 46, 0.04, 28, 0, 0, 0, false, true);
    addBox("ext-arrow-stem", hazardYellowMat, 0, 0.006, -18.5, 0.52, 0.01, 4.5);
    addBox("ext-arrow-l", hazardYellowMat, -0.62, 0.006, -20.5, 1.55, 0.01, 0.46, 0, 42, 0);
    addBox("ext-arrow-r", hazardYellowMat, 0.62, 0.006, -20.5, 1.55, 0.01, 0.46, 0, -42, 0);
    addBox("ext-vista-card", vistaMat, 0, 5.2, -32, 48, 15.5, 0.2, 0, 0, 0, false, false);

    // Brick wainscoting curb along lower side walls for architectural grounding
    addBox("wall-kick-l", brickMat, -15.2, 0.65, 0, 0.35, 1.3, 26.8);
    addBox("wall-kick-r", brickMat, 15.2, 0.65, 0, 0.35, 1.3, 26.8);

    // Side-wall framed technical automotive posters
    addBox("poster-left-a", posterBlueMat, -15.28, 3.6, -6.2, 0.08, 2.15, 3.4);
    addBox("poster-back-l", posterTrackMat, -7.8, 4.35, -12.66, 3.2, 2.0, 0.08);
    addBox("poster-back-r", posterDynoMat, 7.8, 4.35, -12.66, 3.2, 2.0, 0.08);
    addBox("poster-right-a", posterTrackMat, 15.28, 3.6, -6.2, 0.08, 2.15, 3.4);

    // Overhead pendant shop lamp shades + steel drop cords
    const pendantCoords: ReadonlyArray<[number, number]> = [
      [-6.5, -2.5], [6.5, -2.5], [-6.5, 3.8], [6.5, 3.8]
    ];
    for (let i = 0; i < pendantCoords.length; i++) {
      const [px, pz] = pendantCoords[i]!;
      addBox(`pendant-rod-${i}`, darkSteelMat, px, 7.1, pz, 0.05, 1.15, 0.05);
      const shade = new pc.Entity(`pendant-shade-${i}`);
      shade.addComponent("render", { type: "cone", material: darkSteelMat, castShadows: false });
      shade.setPosition(px, 6.45, pz);
      shade.setLocalScale(0.95, 0.42, 0.95);
      app.root.addChild(shade);
      const bulb = new pc.Entity(`pendant-bulb-${i}`);
      bulb.addComponent("render", { type: "sphere", material: ledWhiteMat, castShadows: false });
      bulb.setPosition(px, 6.32, pz);
      bulb.setLocalScale(0.28, 0.14, 0.28);
      app.root.addChild(bulb);
    }

    // Overhead chain hoist suspended slightly behind center of bay
    addBox("hoist-beam", hazardYellowMat, 2.8, 7.25, -4.6, 0.35, 0.38, 3.6);
    addBox("hoist-drum", darkSteelMat, 2.8, 6.82, -5.2, 0.72, 0.56, 0.62);
    for (let l = 0; l < 7; l++) {
      addBox(`hoist-chain-${l}`, turntableMat, 2.8, 6.35 - l * 0.36, -5.2, 0.08, 0.28, 0.12, 0, l % 2 === 0 ? 0 : 90, 0);
    }
    addBox("hoist-hook-block", hazardYellowMat, 2.8, 3.82, -5.2, 0.34, 0.38, 0.26);

    // 2 Tripod LED Work Light Stands framing hero car outside turntable perimeter
    const lightStands: ReadonlyArray<[number, number, number]> = [
      [-6.2, -7.8, 32],
      [6.1, -8.2, -28]
    ];
    lightStands.forEach(([lx, lz, yaw], idx) => {
      const stand = new pc.Entity(`worklight-${idx}`);
      stand.setPosition(lx, 0, lz);
      stand.setEulerAngles(0, yaw, 0);
      app.root.addChild(stand);

      const addPart = (n: string, m: pc.StandardMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): void => {
        const p = new pc.Entity(n);
        p.addComponent("render", { type: "box", material: m, castShadows: true });
        p.setLocalPosition(x, y, z);
        p.setLocalScale(sx, sy, sz);
        if (rx || ry || rz) p.setLocalEulerAngles(rx, ry, rz);
        stand.addChild(p);
      };
      addPart(`wl-pole-${idx}`, hazardYellowMat, 0, 1.05, 0, 0.08, 2.05, 0.08);
      for (let leg = 0; leg < 3; leg++) {
        const ang = (leg * 120 * Math.PI) / 180;
        addPart(`wl-leg-${idx}-${leg}`, darkSteelMat, Math.cos(ang) * 0.34, 0.26, Math.sin(ang) * 0.34, 0.05, 0.68, 0.05, Math.sin(ang) * 44, 0, -Math.cos(ang) * 44);
      }
      addPart(`wl-housing-${idx}`, darkSteelMat, 0, 2.08, 0, 0.92, 0.62, 0.14);
      // 2x3 high-output LED panel array
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          addPart(`wl-led-${idx}-${row}-${col}`, ledWhiteMat, (col - 1) * 0.27, 1.94 + row * 0.26, 0.085, 0.21, 0.19, 0.03);
        }
      }
    });

    // Left wall workbench + perforated tool pegboard + vise + oil cans + gas cylinders + air compressor
    addBox("bench-top", darkSteelMat, -6.2, 0.96, -11.4, 3.8, 0.1, 0.92, 0, 0, 0, true, true);
    addBox("bench-leg-l", toolRedMat, -7.85, 0.48, -11.4, 0.14, 0.96, 0.82);
    addBox("bench-leg-r", toolRedMat, -4.55, 0.48, -11.4, 0.14, 0.96, 0.82);
    addBox("bench-pegboard", darkSteelMat, -6.2, 2.02, -12.48, 3.6, 1.55, 0.06);
    for (let t = 0; t < 7; t++) {
      addBox(`peg-tool-${t}`, alloyMat, -7.45 + t * 0.42, 1.95 + (t % 2) * 0.24, -12.42, 0.08, 0.45 + (t % 3) * 0.12, 0.04, 0, 0, (t % 2 === 0 ? 1 : -1) * 6);
    }
    addBox("bench-vise", toolRedMat, -7.5, 1.15, -11.2, 0.28, 0.28, 0.34);
    addBox("bench-tray", alloyMat, -5.8, 1.05, -11.35, 0.65, 0.08, 0.42);

    // Chained welding gas cylinders (O2 / Argon) with brass valves
    const cylMesh = pc.createCylinder(app.graphicsDevice, { radius: 0.19, height: 1.48, capSegments: 16 });
    this.meshes.push(cylMesh);
    const gasTanks: ReadonlyArray<[number, number, pc.StandardMaterial]> = [
      [-11.8, -8.8, tankTealMat],
      [-11.35, -8.6, tankGreenMat],
      [-10.9, -8.9, oliveDrumMat]
    ];
    gasTanks.forEach(([gx, gz, mat], gi) => {
      const g = new pc.Entity(`gas-tank-${gi}`);
      g.addComponent("render", { meshInstances: [new pc.MeshInstance(cylMesh, mat)], castShadows: true });
      g.setPosition(gx, 0.74, gz);
      app.root.addChild(g);
      const neck = new pc.Entity(`gas-valve-${gi}`);
      neck.addComponent("render", { type: "cylinder", material: brassMat, castShadows: false });
      neck.setPosition(gx, 1.56, gz);
      neck.setLocalScale(0.12, 0.18, 0.12);
      app.root.addChild(neck);
    });

    // Vertical industrial air compressor tank
    const compTank = new pc.Entity("air-compressor-tank");
    compTank.addComponent("render", { type: "cylinder", material: toolRedMat, castShadows: true });
    compTank.setPosition(11.6, 0.92, -9.8);
    compTank.setLocalScale(0.68, 1.84, 0.68);
    app.root.addChild(compTank);
    addBox("air-compressor-motor", darkSteelMat, 11.6, 1.98, -9.8, 0.54, 0.36, 0.46);

    // Open cardboard parts box & oil jerry cans on left apron flank
    addBox("parts-box", boxCardMat, -6.9, 0.36, -5.6, 0.92, 0.72, 0.72, 0, 22, 0, true, true);
    addBox("parts-flap-l", boxCardMat, -7.25, 0.78, -5.6, 0.36, 0.04, 0.72, 0, 22, 34);
    addBox("parts-flap-r", boxCardMat, -6.55, 0.78, -5.6, 0.36, 0.04, 0.72, 0, 22, -28);
    for (let jc = 0; jc < 2; jc++) {
      addBox(`oil-can-${jc}`, toolRedMat, -6.1 + jc * 0.42, 0.24, -4.95 - jc * 0.25, 0.28, 0.48, 0.2, 0, jc * 35, 0);
      addBox(`oil-cap-${jc}`, hazardYellowMat, -6.1 + jc * 0.42, 0.51, -4.95 - jc * 0.25, 0.08, 0.08, 0.08);
    }

    // Spare wheel & tire rack with shiny alloy rim faces (behind left side)
    addBox("wheel-rack-l", darkSteelMat, -12.6, 1.25, -0.5, 0.68, 2.5, 0.08);
    addBox("wheel-rack-r", darkSteelMat, -12.6, 1.25, 2.9, 0.68, 2.5, 0.08);
    addBox("wheel-rack-b1", darkSteelMat, -12.6, 0.85, 1.2, 0.62, 0.08, 3.4);
    addBox("wheel-rack-b2", darkSteelMat, -12.6, 1.9, 1.2, 0.62, 0.08, 3.4);
    for (let wr = 0; wr < 4; wr++) {
      const wz = -0.05 + wr * 0.82;
      const rim = new pc.Entity(`spare-rim-${wr}`);
      rim.addComponent("render", { type: "cylinder", material: alloyMat, castShadows: false });
      rim.setPosition(-12.55, 1.32, wz);
      rim.setEulerAngles(0, 0, 90);
      rim.setLocalScale(0.56, 0.22, 0.56);
      app.root.addChild(rim);
    }

    // Right side: A-frame steel workshop ladder + diagnostic laptop cart + floor jack & oil drain pan
    addBox("ladder-l", hazardYellowMat, 11.4, 1.15, -10.8, 0.1, 2.35, 0.08, -14, -24, 0);
    addBox("ladder-r", hazardYellowMat, 12.15, 1.15, -10.45, 0.1, 2.35, 0.08, -14, -24, 0);
    for (let step = 0; step < 5; step++) {
      addBox(`ladder-step-${step}`, darkSteelMat, 11.77, 0.36 + step * 0.42, -10.62 - step * 0.08, 0.78, 0.05, 0.16, 0, -24, 0);
    }

    // Rolling diagnostic telemetry cart near right-rear quarter
    addBox("diag-cart-base", toolRedMat, 6.2, 0.48, -10.8, 0.92, 0.96, 0.62, 0, -26, 0, true, true);
    addBox("diag-screen-frame", darkSteelMat, 6.2, 1.28, -10.9, 0.72, 0.48, 0.06, -12, -26, 0);
    addBox("diag-screen-glow", blueScreenMat, 6.18, 1.28, -10.86, 0.64, 0.4, 0.02, -12, -26, 0);

    // Low-profile red hydraulic floor jack & black oil drain bucket just outside bay perimeter
    addBox("floor-jack-body", toolRedMat, 5.7, 0.12, 2.4, 0.38, 0.16, 0.88, 0, -24, 0, true, true);
    addBox("floor-jack-handle", alloyMat, 5.9, 0.56, 2.9, 0.05, 0.98, 0.05, -28, -24, 0);
    const oilPan = new pc.Entity("oil-drain-bucket");
    oilPan.addComponent("render", { type: "cylinder", material: darkSteelMat, castShadows: true });
    oilPan.setPosition(4.8, 0.24, 3.6);
    oilPan.setLocalScale(0.56, 0.48, 0.56);
    app.root.addChild(oilPan);

    // ----- Grounded Automotive Workshop Props (Outside orbit radius!) -----
    // Left side: Red rolling tool cabinet & workbench
    addBox("tool-chest", toolRedMat, -9.8, 0.65, -7.2, 2.2, 1.3, 0.82, 0, 18, 0, true, true);
    addBox("tool-top", darkSteelMat, -9.8, 1.33, -7.2, 2.26, 0.06, 0.88, 0, 18, 0);
    for (let d = 0; d < 4; d++) {
      addBox(
        `tool-pull-${d}`,
        turntableMat,
        -9.7 + d * 0.01,
        0.3 + d * 0.24,
        -6.77,
        1.65,
        0.04,
        0.05,
        0,
        18,
        0
      );
    }

    // Left stack of rubber tires (proper torus proportions!)
    const tireMesh = pc.createTorus(app.graphicsDevice, {
      tubeRadius: 0.16,
      ringRadius: 0.36,
      segments: 28,
      sides: 14
    });
    this.meshes.push(tireMesh);
    for (let i = 0; i < 4; i++) {
      const t = new pc.Entity(`tire-stack-a-${i}`);
      t.addComponent("render", {
        meshInstances: [new pc.MeshInstance(tireMesh, rubberMat)],
        castShadows: true,
        receiveShadows: true
      });
      t.setPosition(-9.2 + (i % 2) * 0.05, 0.16 + i * 0.29, -3.5);
      app.root.addChild(t);
    }
    for (let i = 0; i < 2; i++) {
      const t = new pc.Entity(`tire-stack-b-${i}`);
      t.addComponent("render", {
        meshInstances: [new pc.MeshInstance(tireMesh, rubberMat)],
        castShadows: true,
        receiveShadows: true
      });
      t.setPosition(-8.2, 0.16 + i * 0.29, -4.4);
      app.root.addChild(t);
    }

    // Oil drums
    const drumMesh = pc.createCylinder(app.graphicsDevice, {
      radius: 0.34,
      height: 1.05,
      capSegments: 24
    });
    this.meshes.push(drumMesh);
    const drumPositions: ReadonlyArray<[number, number, pc.StandardMaterial]> = [
      [-10.6, -9.8, oliveDrumMat],
      [-9.8, -10.2, toolRedMat],
      [-11.1, -10.6, darkSteelMat],
      [9.4, -10.1, oliveDrumMat]
    ];
    drumPositions.forEach(([x, z, mat], idx) => {
      const d = new pc.Entity(`drum-${idx}`);
      d.addComponent("render", {
        meshInstances: [new pc.MeshInstance(drumMesh, mat)],
        castShadows: true,
        receiveShadows: true
      });
      d.setPosition(x, 0.525, z);
      app.root.addChild(d);
    });

    // Right side: Upgraded two-post hydraulic car lift with swing arms & lift pads
    addBox("lift-post-l", hazardYellowMat, 7.6, 2.1, -6.2, 0.36, 4.2, 0.36, 0, -18, 0, true, true);
    addBox("lift-post-r", hazardYellowMat, 10.6, 2.1, -5.2, 0.36, 4.2, 0.36, 0, -18, 0, true, true);
    addBox("lift-crossbar", darkSteelMat, 9.1, 4.25, -5.7, 3.5, 0.24, 0.24, 0, -18, 0);
    addBox("lift-motor", darkSteelMat, 7.35, 1.85, -6.25, 0.26, 0.62, 0.26, 0, -18, 0);
    addBox("lift-arm-fl", darkSteelMat, 8.2, 0.18, -5.45, 1.25, 0.11, 0.16, 0, -48, 0);
    addBox("lift-arm-fr", darkSteelMat, 9.9, 0.18, -4.9, 1.25, 0.11, 0.16, 0, 12, 0);
    addBox("lift-pad-fl", rubberMat, 8.6, 0.25, -4.95, 0.26, 0.08, 0.26);
    addBox("lift-pad-fr", rubberMat, 9.5, 0.25, -4.5, 0.26, 0.08, 0.26);

    // Safety cones flanking bay entrance (with white reflective collar bands!)
    const conePositions: ReadonlyArray<[number, number]> = [
      [-4.4, -10.2],
      [4.5, -10.5],
      [-5.1, -15.8],
      [4.9, -15.8]
    ];
    conePositions.forEach(([x, z], idx) => {
      const base = new pc.Entity(`cone-base-${idx}`);
      base.addComponent("render", { type: "box", material: rubberMat, castShadows: true });
      base.setPosition(x, 0.03, z);
      base.setLocalScale(0.46, 0.06, 0.46);
      app.root.addChild(base);
      const c = new pc.Entity(`cone-${idx}`);
      c.addComponent("render", { type: "cone", material: orangeBar, castShadows: true });
      c.setPosition(x, 0.36, z);
      c.setLocalScale(0.36, 0.66, 0.36);
      app.root.addChild(c);
      const band = new pc.Entity(`cone-band-${idx}`);
      band.addComponent("render", { type: "cylinder", material: alloyMat, castShadows: false });
      band.setPosition(x, 0.4, z);
      band.setLocalScale(0.22, 0.11, 0.22);
      app.root.addChild(band);
    });

    // Lighting rig: warm directional key (shadows) + cool bay-door rim + gentle overhead fill
    const key = new pc.Entity("garage-key");
    key.addComponent("light", {
      type: "directional",
      color: new pc.Color(1.0, 0.92, 0.8),
      intensity: 2.35,
      castShadows: false
    });
    key.setEulerAngles(48, 34, 0);
    app.root.addChild(key);
    const keyComp = key.light;
    if (!keyComp) {
      throw new Error("Failed to attach garage key light");
    }
    this.keyLight = keyComp;

    const rim = new pc.Entity("garage-rim");
    rim.addComponent("light", {
      type: "directional",
      color: new pc.Color(0.76, 0.9, 1.0),
      intensity: 1.05,
      castShadows: false
    });
    rim.setEulerAngles(22, -162, 0);
    app.root.addChild(rim);
    this.rimLight = rim.light ?? null;

    const overhead = new pc.Entity("garage-overhead");
    overhead.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.92, 0.82),
      intensity: 2.4,
      range: 22,
      castShadows: false
    });
    overhead.setPosition(0, 6.4, 1.2);
    app.root.addChild(overhead);

    // Camera orbit pointer listeners
    this.onResize = () => app.resizeCanvas();
    this.onPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) return;
      this.isDragging = true;
      this.targetPose = null;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.idleTimer = 0;
    };
    this.onPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.orbitYawDeg -= dx * 0.4;
      this.orbitPitchDeg = Math.max(6, Math.min(50, this.orbitPitchDeg + dy * 0.28));
      this.idleTimer = 0;
    };
    this.onPointerUp = () => {
      this.isDragging = false;
    };
    this.onWheel = (e: WheelEvent) => {
      if (e.target !== canvas) return;
      this.targetPose = null;
      this.orbitDist = Math.max(3.8, Math.min(12.2, this.orbitDist + e.deltaY * 0.004));
      this.idleTimer = 0;
    };

    window.addEventListener("resize", this.onResize);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: true });

    this.applyLoadout(initialLoadout);
    this.instancedArch = new GarageInstancedArchitecture(
      this.app,
      this.app.root,
      isVisualFeatureEnabled(this.visualFeatures, 1)
    );
    const dev = this.app.graphicsDevice;
    const worldPbrOn = isVisualFeatureEnabled(this.visualFeatures, 2);
    this.worldPbrSetters.push(
      attachWorldPbrShader(dev, floorMat, { kind: "garageFloor" }, worldPbrOn),
      attachWorldPbrShader(dev, brickMat, { kind: "wall" }, worldPbrOn),
      attachWorldPbrShader(dev, corrugatedMat, { kind: "metal" }, worldPbrOn),
      attachWorldPbrShader(dev, turntableMat, { kind: "metal" }, worldPbrOn)
    );
    this.vehicleVisual?.setWorldPbrEnabled(worldPbrOn);
    this.vehicleVisual?.setWorldBaseY(0.24);
    this.vehicleVisual?.setContactShadowEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
    const applyGarageVisuals = (): void => {
      const heroOn = isVisualFeatureEnabled(this.visualFeatures, 3);
      const profile = heroOn ? HERO_GARAGE_LIGHTING : BASELINE_GARAGE_LIGHTING;
      applyRenderPipelinePreset(this.app, {
        preset: this.lastGraphicsPreset,
        exposure: profile.exposure,
        camera: this.camera.camera,
        cameraFrame: this.cameraFrame,
        visualFeatures: this.visualFeatures,
        volumetricKind: "garage",
        primaryLight: this.keyLight,
        maxShadowDistance: 26
      });
      applyLightingProfile(this.app.scene, this.keyLight, this.rimLight, profile);
      const reflAllowed =
        this.lastGraphicsPreset === "high" || this.lastGraphicsPreset === "ultra";
      this.planarReflection?.setEnabled(
        reflAllowed && isVisualFeatureEnabled(this.visualFeatures, 5)
      );
      const bloomOn = isVisualFeatureEnabled(this.visualFeatures, 6);
      orangeBar.emissiveIntensity = bloomOn ? 3.6 : 1.8;
      orangeBar.update();
      warmLightMat.emissiveIntensity = bloomOn ? 8.5 : 3.0;
      warmLightMat.update();
      coolLightMat.emissiveIntensity = bloomOn ? 6.0 : 2.2;
      coolLightMat.update();
      this.vehicleVisual?.setEmissiveBloomEnabled(bloomOn);
      this.vehicleVisual?.setVolumetricBeamsEnabled(isVisualFeatureEnabled(this.visualFeatures, 7));
      this.vehicleVisual?.setFresnelRimEnabled(isVisualFeatureEnabled(this.visualFeatures, 8), "garage");
    };
    this.cameraFrame = createHdrCameraFrame(this.app, this.camera.camera);
    this.planarReflection = this.camera.camera
      ? new PlanarReflectionSystem(
          this.app,
          this.camera.camera,
          "garage",
          isVisualFeatureEnabled(this.visualFeatures, 5)
        )
      : null;
    this.unbindVisualHotkeys = bindVisualLevelHotkeys((next) => {
      this.visualFeatures = next;
      this.instancedArch.setEnabled(isVisualFeatureEnabled(this.visualFeatures, 1));
      const pbrOn = isVisualFeatureEnabled(this.visualFeatures, 2);
      for (const setter of this.worldPbrSetters) setter(pbrOn);
      this.vehicleVisual?.setWorldPbrEnabled(pbrOn);
      this.vehicleVisual?.setContactShadowEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
      applyGarageVisuals();
    });
    applyGarageVisuals();

    void this.loadWorkshopTextures(floorMat, brickMat, corrugatedMat, turntableMat);
    void loadAndGenerateEnvAtlas(this.assetLoader, "hdri-garage-studio").then((atlas) => {
      if (this.destroyed || !atlas) {
        atlas?.destroy();
        return;
      }
      this.envAtlasTex = atlas;
      const gProfile = isVisualFeatureEnabled(this.visualFeatures, 3)
        ? HERO_GARAGE_LIGHTING
        : BASELINE_GARAGE_LIGHTING;
      setEnvironmentAtlas(this.app, atlas, gProfile.envIntensity);

      // Optional skybox cubemap so sunlit workshop daylight shows through the open bay door
      const hdrAsset = this.assetLoader.getTexture("hdri-garage-studio");
      if (hdrAsset) {
        const sky = pc.EnvLighting.generateSkyboxCubemap(hdrAsset, 256);
        this.skyboxTex = sky;
        this.app.scene.skybox = sky;
        this.app.scene.skyboxMip = 1;
      }
    });

    app.on("update", this.onUpdate, this);
    app.start();
  }

  private async loadWorkshopTextures(
    floorMat: pc.StandardMaterial,
    brickMat: pc.StandardMaterial,
    corrugatedMat: pc.StandardMaterial,
    turntableMat: pc.StandardMaterial
  ): Promise<void> {
    const bindSet = async (
      mat: pc.StandardMaterial,
      idPrefix: string,
      repeatX: number,
      repeatY: number,
      bumpiness: number
    ): Promise<void> => {
      try {
        const [diff, norm, rough] = await Promise.all([
          this.assetLoader.loadFromManifest(`tex-garage-${idPrefix}-diffuse`),
          this.assetLoader.loadFromManifest(`tex-garage-${idPrefix}-nor_gl`),
          this.assetLoader.loadFromManifest(`tex-garage-${idPrefix}-rough`)
        ]);
        if (this.destroyed) return;

        const configure = (tex: pc.Texture): void => {
          tex.addressU = pc.ADDRESS_REPEAT;
          tex.addressV = pc.ADDRESS_REPEAT;
          tex.anisotropy = 4;
        };
        const dTex = diff.resource as pc.Texture;
        const nTex = norm.resource as pc.Texture;
        const rTex = rough.resource as pc.Texture;
        if (dTex) {
          configure(dTex);
          mat.diffuseMap = dTex;
          mat.diffuseMapTiling.set(repeatX, repeatY);
        }
        if (nTex) {
          configure(nTex);
          mat.normalMap = nTex;
          mat.normalMapTiling.set(repeatX, repeatY);
          mat.bumpiness = bumpiness;
        }
        if (rTex) {
          configure(rTex);
          mat.glossMap = rTex;
          mat.glossMapTiling.set(repeatX, repeatY);
          mat.glossInvert = true;
          mat.gloss = 1.0;
        }
        mat.update();
      } catch (err) {
        console.warn(`[GarageScene] Workshop texture set "${idPrefix}" failed:`, err);
      }
    };

    await Promise.all([
      bindSet(floorMat, "brushed_concrete", 7, 6, 0.45),
      bindSet(brickMat, "brick_4", 4, 2.6, 0.85),
      bindSet(corrugatedMat, "corrugated_iron", 6, 2.2, 0.75),
      bindSet(turntableMat, "metal_plate_02", 2.5, 2.5, 0.35)
    ]);
  }

  setCameraPreset(preset: GarageCameraPreset): void {
    const pose = CAMERA_PRESETS[preset];
    this.targetPose = { ...pose };
    this.idleTimer = 0;
  }

  applyLoadout(loadout: VehicleLoadout): void {
    const vehicleChanged = !this.vehicleVisual || this.currentLoadout.vehicleId !== loadout.vehicleId;
    this.currentLoadout = { ...loadout };

    if (vehicleChanged) {
      this.vehicleVisual?.destroy();
      const cfg = getVehicleConfig(loadout.vehicleId);
      const visual = new VehicleVisual(this.app, "garage-vehicle", cfg, false, this.assetLoader);
      visual.root.reparent(this.turntable);
      visual.root.setLocalPosition(0, 0.24, 0);
      visual.root.setLocalEulerAngles(0, 14, 0);
      this.vehicleVisual = visual;
    }

    this.vehicleVisual?.applyLoadout(loadout);
    this.vehicleVisual?.setWorldPbrEnabled(isVisualFeatureEnabled(this.visualFeatures, 2));
    this.vehicleVisual?.setContactShadowEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
    this.vehicleVisual?.setEmissiveBloomEnabled(isVisualFeatureEnabled(this.visualFeatures, 6));
    this.vehicleVisual?.setVolumetricBeamsEnabled(isVisualFeatureEnabled(this.visualFeatures, 7));
    this.vehicleVisual?.setFresnelRimEnabled(isVisualFeatureEnabled(this.visualFeatures, 8), "garage");
    this.vehicleVisual?.setWorldBaseY(0.24);
    this.vehicleVisual?.setExhaustPreview(this.exhaustPreview);
  }

  setExhaustPreview(active: boolean): void {
    this.exhaustPreview = active;
    this.vehicleVisual?.setExhaustPreview(active);
  }

  applySettings(settings: ControlSettings): void {
    this.lastGraphicsPreset = settings.graphicsPreset;
    const profile = isVisualFeatureEnabled(this.visualFeatures, 3)
      ? HERO_GARAGE_LIGHTING
      : BASELINE_GARAGE_LIGHTING;
    const cfg = applyRenderPipelinePreset(this.app, {
      preset: settings.graphicsPreset,
      exposure: profile.exposure,
      camera: this.camera.camera,
      cameraFrame: this.cameraFrame,
      visualFeatures: this.visualFeatures,
      volumetricKind: "garage",
      primaryLight: this.keyLight,
      maxShadowDistance: 26
    });
    applyLightingProfile(this.app.scene, this.keyLight, this.rimLight, profile);
    this.planarReflection?.setEnabled(
      (settings.graphicsPreset === "high" || settings.graphicsPreset === "ultra") &&
        isVisualFeatureEnabled(this.visualFeatures, 5)
    );
    setEnvironmentAtlas(this.app, cfg.useEnvAtlas ? this.envAtlasTex : null, profile.envIntensity);
    this.app.scene.skybox = cfg.useEnvAtlas ? this.skyboxTex : null;
    this.vehicleVisual?.setGraphicsPreset(settings.graphicsPreset);
  }

  private onUpdate(dt: number): void {
    const step = Math.min(0.05, Math.max(0.001, dt));

    if (this.targetPose) {
      const k = 1 - Math.exp(-6.5 * step);
      this.orbitYawDeg += (this.targetPose.yaw - this.orbitYawDeg) * k;
      this.orbitPitchDeg += (this.targetPose.pitch - this.orbitPitchDeg) * k;
      this.orbitDist += (this.targetPose.dist - this.orbitDist) * k;
      this.lookAtY += (this.targetPose.lookY - this.lookAtY) * k;
      if (
        Math.abs(this.targetPose.yaw - this.orbitYawDeg) < 0.15 &&
        Math.abs(this.targetPose.dist - this.orbitDist) < 0.05
      ) {
        this.targetPose = null;
      }
    } else if (!this.isDragging) {
      this.idleTimer += step;
      if (this.idleTimer > 2.8) {
        this.turntable.rotate(0, step * 8.5, 0);
      }
    }

    const yawRad = (this.orbitYawDeg * Math.PI) / 180;
    const pitchRad = (this.orbitPitchDeg * Math.PI) / 180;
    const r = this.orbitDist;
    const cx = Math.sin(yawRad) * Math.cos(pitchRad) * r;
    const cy = this.lookAtY + Math.sin(pitchRad) * r;
    const cz = Math.cos(yawRad) * Math.cos(pitchRad) * r;

    this.camera.setPosition(cx, cy, cz);
    this.camera.lookAt(0, this.lookAtY, 0);
    this.planarReflection?.update(step);

    if (this.exhaustPreview) {
      this.vehicleVisual?.setExhaustPreview(true);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.unbindVisualHotkeys();
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.app.off("update", this.onUpdate, this);
    this.vehicleVisual?.destroy();
    setEnvironmentAtlas(this.app, null, 1.0);
    this.app.scene.skybox = null;
    this.envAtlasTex?.destroy();
    this.skyboxTex?.destroy();
    for (const tex of this.ownedTextures) tex.destroy();
    this.envAtlasTex = null;
    this.skyboxTex = null;
    this.assetLoader.dispose();
    for (const m of this.materials) m.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    this.instancedArch.destroy();
    this.planarReflection?.destroy();
    destroyHdrCameraFrame(this.cameraFrame);
    this.app.destroy();
  }
}
