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
import {
  makeAlloyWheelTexture,
  makeCardboardBoxTexture,
  makeLedWorklightTexture,
  makeLiftSteelTexture,
  makeOilDrumTexture,
  makePegboardTexture,
  makeSoftContactAoTexture,
  makeSoftGodRayTexture,
  makeToolChestTexture,
  makeTurntableDeckTexture,
  makeTurntableGlowRingTexture,
  makeWallBaseAoTexture
} from "./GarageTextures";

export type GarageCameraPreset = "hero" | "front" | "side" | "rear" | "interior" | "top";

export interface GarageLoadProgress {
  readonly percent: number;
  readonly stage: string;
  readonly done: boolean;
}

interface CameraPose {
  yaw: number;
  pitch: number;
  dist: number;
  lookY: number;
}

const IGNITION_START_POSE: CameraPose = { yaw: -34, pitch: 7, dist: 5.55, lookY: 0.78 };
const IGNITION_DURATION_SEC = 2.15;

const CAMERA_PRESETS: Readonly<Record<GarageCameraPreset, CameraPose>> = {
  hero: { yaw: 21, pitch: 14, dist: 8.65, lookY: 0.94 },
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

function makeHazardStripeTexture(device: pc.GraphicsDevice): pc.Texture {
  const can = document.createElement("canvas");
  can.width = 64;
  can.height = 512;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = "#121418";
  ctx.fillRect(0, 0, 64, 512);
  ctx.fillStyle = "#E8B028";
  for (let y = -64; y < 580; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 36);
    ctx.lineTo(64, y + 66);
    ctx.lineTo(0, y + 30);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new pc.Texture(device, { width: 64, height: 512, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(can);
  tex.addressU = pc.ADDRESS_CLAMP_TO_EDGE;
  tex.addressV = pc.ADDRESS_REPEAT;
  return tex;
}

function makeGarageBannerTexture(device: pc.GraphicsDevice): pc.Texture {
  const can = document.createElement("canvas");
  can.width = 256;
  can.height = 512;
  const ctx = can.getContext("2d")!;
  ctx.fillStyle = "#14161D";
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = "#F0185A";
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 496, 256, 16);
  ctx.font = "italic 800 108px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#F6F7FA";
  ctx.fillText("ID", 128, 210);
  ctx.strokeStyle = "#F0185A";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(42, 340); ctx.lineTo(214, 260);
  ctx.stroke();
  const tex = new pc.Texture(device, { width: 256, height: 512, format: pc.PIXELFORMAT_RGBA8, mipmaps: true });
  tex.setSource(can);
  return tex;
}

function makeGarageSignTexture(device: pc.GraphicsDevice): pc.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Transparent painted-on-brick wordmark matching reference aesthetic
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.font = "italic 800 124px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.fillStyle = "rgba(0,0,0,0.52)";
    ctx.fillText("IRON DRIFT", 516, 108);
    ctx.fillStyle = "#F0F3F7";
    ctx.fillText("IRON DRIFT", 512, 104);

    ctx.fillStyle = "#C4CBD4";
    ctx.font = "700 34px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    ctx.fillText("THE FOUNDRY GARAGE", 512, 186);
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
  private ignitionActive = false;
  private ignitionElapsed = 0;
  private readonly baseKeyIntensity: number;
  private readonly baseRimIntensity: number;
  private readonly onLoadProgress?: (progress: GarageLoadProgress) => void;
  private loadedTexSets = 0;
  private readonly totalTexSets = 5;
  private hdriReady = false;
  private vehicleReady = false;

  private readonly onResize: () => void;
  private readonly onPointerDown: (e: PointerEvent) => void;
  private readonly onPointerMove: (e: PointerEvent) => void;
  private readonly onPointerUp: () => void;
  private readonly onWheel: (e: WheelEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialLoadout: VehicleLoadout,
    onLoadProgress?: (progress: GarageLoadProgress) => void
  ) {
    this.currentLoadout = { ...initialLoadout };
    this.onLoadProgress = onLoadProgress;
    this.baseKeyIntensity = HERO_GARAGE_LIGHTING.sunIntensity;
    this.baseRimIntensity = HERO_GARAGE_LIGHTING.rimIntensity;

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

    // Core moody PBR workshop materials (deeper brick/corrugated contrast + crisp highlights)
    const floorMat = makeMat("#7E848E", 0.14, 0.58);
    const brickMat = makeMat("#8D6D62", 0.04, 0.16);
    const corrugatedMat = makeMat("#565E68", 0.62, 0.42);
    const liftSteelTex = makeLiftSteelTexture(app.graphicsDevice);
    const contactAoTex = makeSoftContactAoTexture(app.graphicsDevice);
    const wallBaseAoTex = makeWallBaseAoTexture(app.graphicsDevice);
    const turntableDeckTex = makeTurntableDeckTexture(app.graphicsDevice);
    const turntableHaloTex = makeTurntableGlowRingTexture(app.graphicsDevice);
    const pegboardTex = makePegboardTexture(app.graphicsDevice);
    const toolChestTex = makeToolChestTexture(app.graphicsDevice);
    const cardboardTex = makeCardboardBoxTexture(app.graphicsDevice);
    const drumBlackTex = makeOilDrumTexture(app.graphicsDevice, "#262A30", "#4A525C");
    const drumGreenTex = makeOilDrumTexture(app.graphicsDevice, "#265E3C", "#42855B");
    const drumRedTex = makeOilDrumTexture(app.graphicsDevice, "#8A2220", "#C43C38");
    const alloyWheelTex = makeAlloyWheelTexture(app.graphicsDevice);
    const worklightTex = makeLedWorklightTexture(app.graphicsDevice);
    const godRayTex = makeSoftGodRayTexture(app.graphicsDevice);
    this.ownedTextures.push(
      liftSteelTex,
      contactAoTex,
      wallBaseAoTex,
      turntableDeckTex,
      turntableHaloTex,
      pegboardTex,
      toolChestTex,
      cardboardTex,
      drumBlackTex,
      drumGreenTex,
      drumRedTex,
      alloyWheelTex,
      worklightTex,
      godRayTex
    );

    const turntableMat = new pc.StandardMaterial();
    turntableMat.diffuse = new pc.Color().fromString("#D4DAE2");
    turntableMat.diffuseMap = turntableDeckTex;
    turntableMat.metalness = 0.68;
    turntableMat.gloss = 0.62;
    turntableMat.useMetalness = true;
    turntableMat.update();

    const turntableHaloMat = new pc.StandardMaterial();
    turntableHaloMat.diffuse = new pc.Color(0, 0, 0);
    turntableHaloMat.emissive = new pc.Color(1, 0.72, 0.32);
    turntableHaloMat.emissiveMap = turntableHaloTex;
    turntableHaloMat.emissiveIntensity = 3.2;
    turntableHaloMat.opacityMap = turntableHaloTex;
    turntableHaloMat.opacityMapChannel = "a";
    turntableHaloMat.opacity = 0.96;
    turntableHaloMat.blendType = pc.BLEND_ADDITIVEALPHA;
    turntableHaloMat.depthWrite = false;
    turntableHaloMat.useLighting = false;
    turntableHaloMat.update();

    const darkSteelMat = makeMat("#1D2229", 0.85, 0.56);
    const toolRedMat = makeMat("#A42420", 0.58, 0.66);
    const toolChestMat = new pc.StandardMaterial();
    toolChestMat.diffuseMap = toolChestTex;
    toolChestMat.metalness = 0.55;
    toolChestMat.gloss = 0.68;
    toolChestMat.useMetalness = true;
    toolChestMat.update();

    const pegboardMat = new pc.StandardMaterial();
    pegboardMat.diffuseMap = pegboardTex;
    pegboardMat.emissiveMap = pegboardTex;
    pegboardMat.emissiveIntensity = 0.42;
    pegboardMat.metalness = 0.45;
    pegboardMat.gloss = 0.44;
    pegboardMat.useMetalness = true;
    pegboardMat.update();

    const cardboardMat = new pc.StandardMaterial();
    cardboardMat.diffuseMap = cardboardTex;
    cardboardMat.metalness = 0.0;
    cardboardMat.gloss = 0.16;
    cardboardMat.useMetalness = true;
    cardboardMat.update();

    const makeDrumMat = (tex: pc.Texture): pc.StandardMaterial => {
      const m = new pc.StandardMaterial();
      m.diffuseMap = tex;
      m.metalness = 0.56;
      m.gloss = 0.46;
      m.useMetalness = true;
      m.update();
      return m;
    };
    const drumBlackMat = makeDrumMat(drumBlackTex);
    const drumGreenMat = makeDrumMat(drumGreenTex);
    const drumRedMat = makeDrumMat(drumRedTex);

    const alloyWheelMat = new pc.StandardMaterial();
    alloyWheelMat.diffuseMap = alloyWheelTex;
    alloyWheelMat.metalness = 0.85;
    alloyWheelMat.gloss = 0.78;
    alloyWheelMat.useMetalness = true;
    alloyWheelMat.update();

    const worklightFaceMat = new pc.StandardMaterial();
    worklightFaceMat.diffuseMap = worklightTex;
    worklightFaceMat.emissiveMap = worklightTex;
    worklightFaceMat.emissive = new pc.Color(1, 0.94, 0.82);
    worklightFaceMat.emissiveIntensity = 4.2;
    worklightFaceMat.useLighting = false;
    worklightFaceMat.update();

    const hazardYellowMat = makeMat("#9A7428", 0.18, 0.28);
    const liftSteelMat = new pc.StandardMaterial();
    liftSteelMat.diffuseMap = liftSteelTex;
    liftSteelMat.metalness = 0.58;
    liftSteelMat.gloss = 0.48;
    liftSteelMat.useMetalness = true;
    liftSteelMat.update();

    const contactAoMat = new pc.StandardMaterial();
    contactAoMat.diffuse = new pc.Color(0, 0, 0);
    contactAoMat.opacityMap = contactAoTex;
    contactAoMat.opacityMapChannel = "a";
    contactAoMat.opacity = 0.78;
    contactAoMat.blendType = pc.BLEND_NORMAL;
    contactAoMat.depthWrite = false;
    contactAoMat.useLighting = false;
    contactAoMat.update();

    const wallBaseAoMat = new pc.StandardMaterial();
    wallBaseAoMat.diffuse = new pc.Color(0, 0, 0);
    wallBaseAoMat.opacityMap = wallBaseAoTex;
    wallBaseAoMat.opacityMapChannel = "a";
    wallBaseAoMat.opacity = 0.72;
    wallBaseAoMat.blendType = pc.BLEND_NORMAL;
    wallBaseAoMat.depthWrite = false;
    wallBaseAoMat.useLighting = false;
    wallBaseAoMat.update();
    this.materials.push(liftSteelMat, contactAoMat, wallBaseAoMat);
    const rubberMat = makeMat("#1A1D22", 0.0, 0.18);
    const oliveDrumMat = drumGreenMat;
    const orangeBar = makeMat(COLOR_PALETTE.primary, 0.1, 0.8, COLOR_PALETTE.primary, 1.8);
    const warmLightMat = makeMat("#FFF0D8", 0.1, 0.9, "#FFE3B8", 3.0);
    const coolLightMat = makeMat("#CFEFFF", 0.1, 0.9, "#A6E4FF", 2.2);
    const glassBayMat = makeMat("#202B33", 0.9, 0.92);
    this.materials.push(
      floorMat,
      brickMat,
      corrugatedMat,
      turntableMat,
      turntableHaloMat,
      darkSteelMat,
      toolRedMat,
      toolChestMat,
      pegboardMat,
      cardboardMat,
      drumBlackMat,
      drumGreenMat,
      drumRedMat,
      alloyWheelMat,
      worklightFaceMat,
      hazardYellowMat,
      rubberMat,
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

    // Weathered thin industrial ochre safety perimeter lines
    addBox("bay-line-n", hazardYellowMat, 0, 0.011, -5.2, 10.5, 0.016, 0.095);
    addBox("bay-line-s", hazardYellowMat, 0, 0.011, 5.2, 10.5, 0.016, 0.095);
    addBox("bay-line-w", hazardYellowMat, -5.2, 0.011, 0, 0.095, 0.016, 10.45);
    addBox("bay-line-e", hazardYellowMat, 5.2, 0.011, 0, 0.095, 0.016, 10.45);

    // Soft grounded wall-to-floor ambient occlusion gradient strips + prop contact AO decals
    const addAoPad = (name: string, x: number, z: number, sx: number, sz: number): void => {
      const p = new pc.Entity(name);
      p.addComponent("render", { type: "plane", material: contactAoMat, castShadows: false, receiveShadows: false });
      p.setPosition(x, 0.014, z);
      p.setLocalScale(sx, 1, sz);
      app.root.addChild(p);
    };
    const addWallSeam = (name: string, x: number, z: number, w: number, rotY: number): void => {
      const p = new pc.Entity(name);
      p.addComponent("render", { type: "plane", material: wallBaseAoMat, castShadows: false, receiveShadows: false });
      p.setPosition(x, 0.013, z);
      p.setEulerAngles(0, rotY, 0);
      p.setLocalScale(w, 1, 2.2);
      app.root.addChild(p);
    };
    addWallSeam("ao-seam-back-l", -9.6, -11.6, 12.2, 0);
    addWallSeam("ao-seam-back-r", 9.6, -11.6, 12.2, 0);
    addWallSeam("ao-seam-left", -14.2, 0, 26.2, 90);
    addWallSeam("ao-seam-right", 14.2, 0, 26.2, -90);
    addAoPad("ao-tires", -8.8, -3.7, 3.6, 3.2);
    addAoPad("ao-chest", -9.8, -7.2, 3.4, 2.2);
    addAoPad("ao-box", -6.6, -5.4, 2.6, 2.4);
    addAoPad("ao-bench", -6.2, -11.4, 4.8, 2.2);
    addAoPad("ao-drums-l", -10.5, -10.1, 3.4, 2.8);
    addAoPad("ao-drum-r", 9.4, -10.1, 1.8, 1.8);
    addAoPad("ao-comp", 11.6, -9.8, 1.9, 1.9);
    addAoPad("ao-lift-l", 7.6, -6.2, 1.8, 1.8);
    addAoPad("ao-lift-r", 10.6, -5.2, 1.8, 1.8);
    addAoPad("ao-diag", 6.2, -10.8, 2.0, 1.8);
    addAoPad("ao-wl-l", -6.2, -7.8, 1.6, 1.6);
    addAoPad("ao-wl-r", 6.1, -8.2, 1.6, 1.6);
    addAoPad("ao-fg-drum", 4.9, 4.0, 2.2, 2.0);
    addAoPad("ao-jack", 5.7, 2.4, 1.6, 1.8);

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

    // Outer brushed steel bevel bezel + flush recessed warm-amber optical halo LED ring
    const rimMesh = pc.createTorus(app.graphicsDevice, {
      tubeRadius: 0.072,
      ringRadius: 4.18,
      segments: 64,
      sides: 14
    });
    this.meshes.push(rimMesh);
    const ring = new pc.Entity("turntable-ring-bezel");
    ring.addComponent("render", {
      meshInstances: [new pc.MeshInstance(rimMesh, darkSteelMat)],
      castShadows: false,
      receiveShadows: true
    });
    ring.setPosition(0, 0.23, 0);
    this.turntable.addChild(ring);

    const haloPlane = new pc.Entity("turntable-led-halo");
    haloPlane.addComponent("render", {
      type: "plane",
      material: turntableHaloMat,
      castShadows: false,
      receiveShadows: false
    });
    haloPlane.setPosition(0, 0.246, 0);
    haloPlane.setLocalScale(8.88, 1, 8.88);
    this.turntable.addChild(haloPlane);

    const segAmberMat = makeMat("#FFB048", 0.1, 0.8, "#FF9A28", 4.6);
    this.materials.push(segAmberMat);

    // Overhead warm golden showroom spotlight aimed straight down onto the car & brushed steel stage
    const stageSpot = new pc.Entity("turntable-hero-spot");
    stageSpot.addComponent("light", {
      type: "spot",
      color: new pc.Color(1.0, 0.84, 0.58),
      intensity: 20.5,
      range: 18,
      innerConeAngle: 24,
      outerConeAngle: 50,
      falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED,
      castShadows: true,
      shadowResolution: 1024,
      shadowBias: 0.006,
      normalOffsetBias: 0.022,
      shadowType: pc.SHADOW_PCF3_32F
    });
    stageSpot.setPosition(0, 7.1, 0.8);
    stageSpot.setEulerAngles(6, 0, 0);
    app.root.addChild(stageSpot);

    // Restrained warm workshop pools + deep recessed cool rear hangar (keeps car hero!)
    const pools: ReadonlyArray<[number, number, number, number, number, number, number]> = [
      [-6.2, 4.2, -10.8, 1.0, 0.78, 0.52, 3.6],
      [7.4, 4.0, -9.8, 1.0, 0.78, 0.54, 3.2],
      [0, 5.2, -22.5, 0.68, 0.84, 1.0, 2.2]
    ];
    pools.forEach(([x, y, z, r, g, b, intensity], pi) => {
      const pl = new pc.Entity(`workshop-pool-${pi}`);
      pl.addComponent("light", {
        type: "point",
        color: new pc.Color(r, g, b),
        intensity,
        range: 16,
        castShadows: false
      });
      pl.setPosition(x, y, z);
      app.root.addChild(pl);
    });

    // ----- Enclosed Workshop Walls & Open Hazard-Striped Bay Door -----
    addBox("wall-back-left", brickMat, -9.8, 4.2, -13.0, 12.4, 8.4, 0.6);
    addBox("wall-back-right", brickMat, 9.8, 4.2, -13.0, 12.4, 8.4, 0.6);
    addBox("wall-back-header", brickMat, 0, 6.55, -13.0, 7.6, 3.7, 0.6);
    // Steel bay door frame + diagonal black/yellow hazard jamb stripes
    const hazardTex = makeHazardStripeTexture(app.graphicsDevice);
    this.ownedTextures.push(hazardTex);
    const hazardStripeMat = new pc.StandardMaterial();
    hazardStripeMat.diffuseMap = hazardTex;
    hazardStripeMat.metalness = 0.25;
    hazardStripeMat.gloss = 0.35;
    hazardStripeMat.useMetalness = true;
    hazardStripeMat.update();
    this.materials.push(hazardStripeMat);
    // Cast real back-side shadows on bay jambs, sconces, monitor frames, workbench, lift, racks & tools
    addBox("door-frame-l", hazardStripeMat, -3.72, 2.38, -12.78, 0.34, 4.76, 0.26, 0, 0, 0, true, true);
    addBox("door-frame-r", hazardStripeMat, 3.72, 2.38, -12.78, 0.34, 4.76, 0.26, 0, 0, 0, true, true);
    addBox("door-frame-top", darkSteelMat, 0, 4.88, -12.82, 7.9, 0.34, 0.48, 0, 0, 0, true, true);
    addBox("door-shutter", corrugatedMat, 0, 4.3, -12.86, 7.1, 0.96, 0.16);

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

    // ----- Original Transparent Painted-on-Brick Sign ("IRON DRIFT // THE FOUNDRY GARAGE") -----
    const signTex = makeGarageSignTexture(app.graphicsDevice);
    this.ownedTextures.push(signTex);
    const signMat = new pc.StandardMaterial();
    signMat.diffuseMap = signTex;
    signMat.emissiveMap = signTex;
    signMat.emissiveIntensity = 0.85;
    signMat.opacityMap = signTex;
    signMat.opacityMapChannel = "a";
    signMat.blendType = pc.BLEND_NORMAL;
    signMat.depthWrite = false;
    signMat.update();
    this.materials.push(signMat);
    addBox("garage-sign", signMat, 0, 6.22, -12.64, 7.8, 1.9, 0.02);

    // ----- Overhead LED Strip Fixtures & Pendant Bay Lamps -----
    addBox("led-bar-center-a", warmLightMat, -2.5, 7.28, 1.6, 5.2, 0.12, 0.28);
    addBox("led-bar-center-b", warmLightMat, 2.5, 7.28, 1.6, 5.2, 0.12, 0.28);
    addBox("led-bar-rear", coolLightMat, 0, 7.28, -5.2, 9.6, 0.12, 0.26);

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

    // ----- Deep Moody Secondary Hangar Bay Beyond the Roll-Up Door (Matches Reference!) -----
    const innerBayFloorMat = makeMat("#363B44", 0.16, 0.5);
    const innerBayWallMat = makeMat("#242A34", 0.48, 0.36);
    const hangarLightMat = makeMat("#EAF4FF", 0.05, 0.9, "#DCEEFF", 5.2);
    const winGlassMat = makeMat("#9BC8F2", 0.1, 0.9, "#B6DCFF", 3.4);
    const godRayMat = new pc.StandardMaterial();
    godRayMat.diffuse = new pc.Color(0, 0, 0);
    godRayMat.emissive = new pc.Color(0.76, 0.9, 1.0);
    godRayMat.emissiveMap = godRayTex;
    godRayMat.emissiveIntensity = 0.65;
    godRayMat.opacityMap = godRayTex;
    godRayMat.opacityMapChannel = "a";
    godRayMat.opacity = 0.24;
    godRayMat.blendType = pc.BLEND_ADDITIVEALPHA;
    godRayMat.depthWrite = false;
    godRayMat.cull = pc.CULLFACE_NONE;
    godRayMat.useLighting = false;
    godRayMat.update();
    const bannerTex = makeGarageBannerTexture(app.graphicsDevice);
    this.ownedTextures.push(bannerTex);
    const bannerMat = new pc.StandardMaterial();
    bannerMat.diffuseMap = bannerTex;
    bannerMat.emissiveMap = bannerTex;
    bannerMat.emissiveIntensity = 0.35;
    bannerMat.metalness = 0.05;
    bannerMat.gloss = 0.22;
    bannerMat.useMetalness = true;
    bannerMat.update();
    this.materials.push(innerBayFloorMat, innerBayWallMat, hangarLightMat, winGlassMat, godRayMat, bannerMat);

    // Secondary enclosed hangar bay behind doorway
    addBox("hangar-floor", innerBayFloorMat, 0, -0.02, -23.0, 22, 0.04, 21, 0, 0, 0, false, true);
    addBox("hangar-back", innerBayWallMat, 0, 3.8, -32.8, 22, 7.8, 0.5);
    addBox("hangar-left", innerBayWallMat, -10.8, 3.8, -23.0, 0.5, 7.8, 21);
    addBox("hangar-right", innerBayWallMat, 10.8, 3.8, -23.0, 0.5, 7.8, 21);
    addBox("hangar-ceil", darkSteelMat, 0, 7.5, -23.0, 22, 0.4, 21);
    // Painted yellow arrow + yellow rear bollard + crisp horizontal LED shop bars inside back bay
    addBox("hangar-arrow-stem", hazardYellowMat, 0, 0.006, -18.2, 0.48, 0.01, 4.2);
    addBox("hangar-arrow-l", hazardYellowMat, -0.62, 0.006, -20.1, 1.5, 0.01, 0.42, 0, 42, 0);
    addBox("hangar-arrow-r", hazardYellowMat, 0.62, 0.006, -20.1, 1.5, 0.01, 0.42, 0, -42, 0);
    addBox("hangar-post-y", hazardYellowMat, 1.8, 1.5, -31.8, 0.68, 3.0, 0.68);
    addBox("hangar-led-a", hangarLightMat, -2.4, 4.8, -25.0, 3.8, 0.14, 0.18);
    addBox("hangar-led-b", hangarLightMat, 2.4, 4.8, -25.0, 3.8, 0.14, 0.18);
    addBox("hangar-led-door", hangarLightMat, 0, 4.65, -13.35, 5.2, 0.09, 0.12);

    // Upper-left industrial factory mullioned windows + angled volumetric daylight shafts
    for (let wi = 0; wi < 3; wi++) {
      const wz = -8.2 + wi * 4.6;
      addBox(`left-win-glass-${wi}`, winGlassMat, -15.32, 5.85, wz, 0.06, 2.25, 3.6);
      addBox(`left-win-frame-${wi}`, darkSteelMat, -15.26, 5.85, wz, 0.1, 0.12, 3.7);
      addBox(`left-win-v1-${wi}`, darkSteelMat, -15.26, 5.85, wz - 0.9, 0.1, 2.35, 0.1);
      addBox(`left-win-v2-${wi}`, darkSteelMat, -15.26, 5.85, wz + 0.9, 0.1, 2.35, 0.1);
    }
    const ray = new pc.Entity("garage-sun-shaft-a");
    ray.addComponent("render", { type: "plane", material: godRayMat, castShadows: false, receiveShadows: false });
    ray.setPosition(-9.6, 3.8, -5.2);
    ray.setEulerAngles(24, 16, -54);
    ray.setLocalScale(4.6, 1, 10.5);
    app.root.addChild(ray);

    // Crimson vertical ID// shop banner on left wall
    addBox("id-banner", bannerMat, -15.16, 4.1, -9.8, 0.05, 2.8, 1.3);

    // Warm brick wall sconce downlights flanking bay doorway
    for (const sx of [-4.4, 4.4]) {
      addBox(`sconce-housing-${sx}`, darkSteelMat, sx, 4.5, -12.56, 0.36, 0.42, 0.34, 0, 0, 0, true, true);
      addBox(`sconce-bulb-${sx}`, segAmberMat, sx, 4.28, -12.52, 0.24, 0.12, 0.2);
      const sp = new pc.Entity(`sconce-light-${sx}`);
      sp.addComponent("light", { type: "point", color: new pc.Color(1.0, 0.62, 0.24), intensity: 2.6, range: 7.5, castShadows: false });
      sp.setPosition(sx, 4.1, -12.1);
      app.root.addChild(sp);
    }

    // Brick wainscoting curb along lower side walls for architectural grounding
    addBox("wall-kick-l", brickMat, -15.2, 0.65, 0, 0.35, 1.3, 26.8);
    addBox("wall-kick-r", brickMat, 15.2, 0.65, 0, 0.35, 1.3, 26.8);

    // Two large sharp glowing glass wall monitors flanking the bay doorway
    addBox("poster-back-l-frame", darkSteelMat, -6.9, 4.25, -12.68, 3.7, 2.25, 0.1, 0, 0, 0, true, true);
    addBox("poster-back-l", posterTrackMat, -6.9, 4.25, -12.61, 3.45, 2.02, 0.05);
    addBox("poster-back-r-frame", darkSteelMat, 6.9, 4.25, -12.68, 3.7, 2.25, 0.1, 0, 0, 0, true, true);
    addBox("poster-back-r", posterDynoMat, 6.9, 4.25, -12.61, 3.45, 2.02, 0.05);
    addBox("poster-right-a", posterBlueMat, 15.28, 3.6, -6.2, 0.08, 2.15, 3.4);

    // Foreground right recessed steel drainage grate + black oil drum + red jerry can (just outside bay line)
    addBox("drain-grate", darkSteelMat, 5.5, 0.015, 3.1, 1.35, 0.02, 0.72);
    for (let gi = -3; gi <= 3; gi++) {
      addBox(`drain-slot-${gi}`, alloyMat, 5.5 + gi * 0.18, 0.024, 3.1, 0.04, 0.015, 0.66);
    }
    const fgDrum = new pc.Entity("fg-black-drum");
    fgDrum.addComponent("render", { type: "cylinder", material: drumBlackMat, castShadows: true });
    fgDrum.setPosition(4.65, 0.44, 4.15);
    fgDrum.setLocalScale(0.56, 0.88, 0.56);
    app.root.addChild(fgDrum);
    addBox("fg-jerry-can", drumRedMat, 5.2, 0.28, 3.85, 0.34, 0.56, 0.22, 0, -28, 0, true, true);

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

    // Overhead ceiling conduit & warm under-cabinet pegboard LED strip (removed floating yellow cube)
    addBox("pegboard-led-bar", ledWhiteMat, -6.2, 2.86, -12.35, 3.5, 0.06, 0.09);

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
      addPart(`wl-housing-${idx}`, darkSteelMat, 0, 2.08, 0, 0.96, 0.66, 0.14);
      addPart(`wl-face-${idx}`, worklightFaceMat, 0, 2.08, 0.075, 0.88, 0.58, 0.02);
    });

    // Left wall workbench + photorealistic perforated tool pegboard + red drawer legs
    addBox("bench-top", cardboardMat, -6.2, 0.96, -11.4, 3.8, 0.1, 0.92, 0, 0, 0, true, true);
    addBox("bench-leg-l", toolChestMat, -7.85, 0.48, -11.4, 0.48, 0.96, 0.82, 0, 0, 0, true, true);
    addBox("bench-leg-r", toolChestMat, -4.55, 0.48, -11.4, 0.48, 0.96, 0.82, 0, 0, 0, true, true);
    addBox("bench-pegboard", pegboardMat, -6.2, 2.02, -12.48, 3.7, 1.65, 0.06, 0, 0, 0, true, true);
    addBox("bench-vise", toolRedMat, -7.5, 1.15, -11.2, 0.28, 0.28, 0.34, 0, 0, 0, true, true);
    addBox("bench-tray", alloyMat, -5.8, 1.05, -11.35, 0.65, 0.08, 0.42, 0, 0, 0, true, true);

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
    addBox("air-compressor-motor", darkSteelMat, 11.6, 1.98, -9.8, 0.54, 0.36, 0.46, 0, 0, 0, true, true);

    // Corrugated kraft cardboard parts box with packing tape & FRAGILE label
    addBox("parts-box", cardboardMat, -6.9, 0.36, -5.6, 0.92, 0.72, 0.72, 0, 22, 0, true, true);
    addBox("parts-flap-l", cardboardMat, -7.25, 0.78, -5.6, 0.36, 0.04, 0.72, 0, 22, 34);
    addBox("parts-flap-r", cardboardMat, -6.55, 0.78, -5.6, 0.36, 0.04, 0.72, 0, 22, -28);
    for (let jc = 0; jc < 2; jc++) {
      addBox(`oil-can-${jc}`, drumRedMat, -6.1 + jc * 0.42, 0.24, -4.95 - jc * 0.25, 0.28, 0.48, 0.2, 0, jc * 35, 0, true, true);
      addBox(`oil-cap-${jc}`, hazardYellowMat, -6.1 + jc * 0.42, 0.51, -4.95 - jc * 0.25, 0.08, 0.08, 0.08);
    }

    // Spare wheel & tire rack with 10-spoke machined alloy wheel faces
    addBox("wheel-rack-l", darkSteelMat, -12.6, 1.25, -0.5, 0.68, 2.5, 0.08, 0, 0, 0, true, true);
    addBox("wheel-rack-r", darkSteelMat, -12.6, 1.25, 2.9, 0.68, 2.5, 0.08, 0, 0, 0, true, true);
    addBox("wheel-rack-b1", darkSteelMat, -12.6, 0.85, 1.2, 0.62, 0.08, 3.4, 0, 0, 0, true, true);
    addBox("wheel-rack-b2", darkSteelMat, -12.6, 1.9, 1.2, 0.62, 0.08, 3.4, 0, 0, 0, true, true);
    for (let wr = 0; wr < 4; wr++) {
      const wz = -0.05 + wr * 0.82;
      const rim = new pc.Entity(`spare-rim-${wr}`);
      rim.addComponent("render", { type: "cylinder", material: alloyWheelMat, castShadows: false });
      rim.setPosition(-12.55, 1.32, wz);
      rim.setEulerAngles(0, 0, 90);
      rim.setLocalScale(0.56, 0.22, 0.56);
      app.root.addChild(rim);
    }

    // Hero leaning racing tire with crisp 10-spoke alloy rim & red caliper peek
    const leanTireMesh = pc.createTorus(app.graphicsDevice, { tubeRadius: 0.16, ringRadius: 0.36, segments: 28, sides: 14 });
    this.meshes.push(leanTireMesh);
    const leanTire = new pc.Entity("leaning-wheel-tire");
    leanTire.addComponent("render", { meshInstances: [new pc.MeshInstance(leanTireMesh, rubberMat)], castShadows: true });
    leanTire.setPosition(-8.2, 0.52, -3.35);
    leanTire.setEulerAngles(78, 22, 16);
    app.root.addChild(leanTire);
    const leanRim = new pc.Entity("leaning-wheel-rim");
    leanRim.addComponent("render", { type: "cylinder", material: alloyWheelMat, castShadows: false });
    leanRim.setPosition(-8.2, 0.52, -3.35);
    leanRim.setEulerAngles(78, 22, 16);
    leanRim.setLocalScale(0.54, 0.16, 0.54);
    app.root.addChild(leanRim);

    // Right side: A-frame steel workshop ladder + diagnostic laptop cart + floor jack & oil drain pan
    addBox("ladder-l", hazardYellowMat, 11.4, 1.15, -10.8, 0.1, 2.35, 0.08, -14, -24, 0, true, true);
    addBox("ladder-r", hazardYellowMat, 12.15, 1.15, -10.45, 0.1, 2.35, 0.08, -14, -24, 0, true, true);
    for (let step = 0; step < 5; step++) {
      addBox(`ladder-step-${step}`, darkSteelMat, 11.77, 0.36 + step * 0.42, -10.62 - step * 0.08, 0.78, 0.05, 0.16, 0, -24, 0, true, true);
    }

    // Rolling diagnostic telemetry cart near right-rear quarter (textured red drawers!)
    addBox("diag-cart-base", toolChestMat, 6.2, 0.48, -10.8, 0.92, 0.96, 0.62, 0, -26, 0, true, true);
    addBox("diag-screen-frame", darkSteelMat, 6.2, 1.28, -10.9, 0.72, 0.48, 0.06, -12, -26, 0);
    addBox("diag-screen-glow", posterTrackMat, 6.18, 1.28, -10.86, 0.64, 0.4, 0.02, -12, -26, 0);

    // Low-profile red hydraulic floor jack near right apron line (drain grate + black drum placed upfront)
    addBox("floor-jack-body", drumRedMat, 5.7, 0.12, 2.4, 0.38, 0.16, 0.88, 0, -24, 0, true, true);
    addBox("floor-jack-handle", alloyMat, 5.9, 0.56, 2.9, 0.05, 0.98, 0.05, -28, -24, 0);

    // ----- Grounded Automotive Workshop Props (Outside orbit radius!) -----
    // Left side: Glossy multi-drawer rolling tool cabinet
    addBox("tool-chest", toolChestMat, -9.8, 0.65, -7.2, 2.2, 1.3, 0.82, 0, 18, 0, true, true);
    addBox("tool-top", darkSteelMat, -9.8, 1.33, -7.2, 2.26, 0.06, 0.88, 0, 18, 0);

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
      [-10.6, -9.8, drumGreenMat],
      [-9.8, -10.2, drumRedMat],
      [-11.1, -10.6, drumBlackMat],
      [9.4, -10.1, drumGreenMat]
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

    // Right side: Weathered textured yellow two-post hydraulic car lift with swing arms & lift pads
    addBox("lift-post-l", liftSteelMat, 7.6, 2.1, -6.2, 0.38, 4.2, 0.38, 0, -18, 0, true, true);
    addBox("lift-post-r", liftSteelMat, 10.6, 2.1, -5.2, 0.38, 4.2, 0.38, 0, -18, 0, true, true);
    addBox("lift-crossbar", darkSteelMat, 9.1, 4.25, -5.7, 3.5, 0.24, 0.24, 0, -18, 0, true, true);
    addBox("lift-motor", darkSteelMat, 7.35, 1.85, -6.25, 0.26, 0.62, 0.26, 0, -18, 0, true, true);
    addBox("lift-arm-fl", darkSteelMat, 8.2, 0.18, -5.45, 1.25, 0.11, 0.16, 0, -48, 0, true, true);
    addBox("lift-arm-fr", darkSteelMat, 9.9, 0.18, -4.9, 1.25, 0.11, 0.16, 0, 12, 0, true, true);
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
    this.emitProgress("LOADING WORKSHOP TEXTURES");

    void this.loadWorkshopTextures(floorMat, brickMat, corrugatedMat, innerBayFloorMat, innerBayWallMat);
    void loadAndGenerateEnvAtlas(this.assetLoader, "hdri-garage-studio")
      .then((atlas) => {
        if (this.destroyed) {
          atlas?.destroy();
          return;
        }
        if (atlas) {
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
        }
      })
      .finally(() => {
        if (this.destroyed) return;
        this.hdriReady = true;
        this.emitProgress(this.vehicleReady ? "IGNITING SYSTEMS" : "ASSEMBLING CHASSIS");
      });

    if (this.vehicleVisual) {
      void this.vehicleVisual.ready.finally(() => {
        if (this.destroyed) return;
        this.vehicleReady = true;
        this.emitProgress("SYSTEMS ONLINE");
      });
    } else {
      this.vehicleReady = true;
      this.emitProgress("SYSTEMS ONLINE");
    }

    app.on("update", this.onUpdate, this);
    app.start();
  }

  private emitProgress(stage: string): void {
    if (!this.onLoadProgress) return;
    const texShare = (this.loadedTexSets / this.totalTexSets) * 35;
    const hdriShare = this.hdriReady ? 25 : 0;
    const vehShare = this.vehicleReady ? 30 : 0;
    const percent = Math.min(100, Math.round(10 + texShare + hdriShare + vehShare));
    const done = this.loadedTexSets >= this.totalTexSets && this.hdriReady && this.vehicleReady;
    this.onLoadProgress({
      percent: done ? 100 : percent,
      stage: done ? "SYSTEMS ONLINE" : stage,
      done
    });
  }

  /**
   * Starts the cinematic low-angle showroom dolly-orbit and overhead light ramp-up
   * right as the boot shutter rolls open.
   */
  playIgnitionReveal(): void {
    this.ignitionActive = true;
    this.ignitionElapsed = 0;
    this.targetPose = null;
    this.idleTimer = 0;
    this.orbitYawDeg = IGNITION_START_POSE.yaw;
    this.orbitPitchDeg = IGNITION_START_POSE.pitch;
    this.orbitDist = IGNITION_START_POSE.dist;
    this.lookAtY = IGNITION_START_POSE.lookY;
    if (this.lastGraphicsPreset !== "low") {
      this.keyLight.intensity = this.baseKeyIntensity * 0.36;
      if (this.rimLight) this.rimLight.intensity = this.baseRimIntensity * 0.42;
    }
  }

  skipIgnitionReveal(): void {
    if (!this.ignitionActive) return;
    this.ignitionActive = false;
    this.orbitYawDeg = CAMERA_PRESETS.hero.yaw;
    this.orbitPitchDeg = CAMERA_PRESETS.hero.pitch;
    this.orbitDist = CAMERA_PRESETS.hero.dist;
    this.lookAtY = CAMERA_PRESETS.hero.lookY;
    this.restoreLightingIntensities();
  }

  private restoreLightingIntensities(): void {
    const profile = isVisualFeatureEnabled(this.visualFeatures, 3)
      ? HERO_GARAGE_LIGHTING
      : BASELINE_GARAGE_LIGHTING;
    this.keyLight.intensity = profile.sunIntensity;
    if (this.rimLight) this.rimLight.intensity = profile.rimIntensity;
  }

  private async loadWorkshopTextures(
    floorMat: pc.StandardMaterial,
    brickMat: pc.StandardMaterial,
    corrugatedMat: pc.StandardMaterial,
    innerBayFloorMat: pc.StandardMaterial,
    innerBayWallMat: pc.StandardMaterial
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
      } finally {
        if (!this.destroyed) {
          this.loadedTexSets++;
          this.emitProgress(this.hdriReady ? "ASSEMBLING CHASSIS" : "GENERATING REFLECTIONS");
        }
      }
    };

    await Promise.all([
      bindSet(floorMat, "brushed_concrete", 7, 6, 0.68),
      bindSet(brickMat, "brick_4", 4, 2.6, 1.45),
      bindSet(corrugatedMat, "corrugated_iron", 6, 2.2, 1.15),
      bindSet(innerBayFloorMat, "brushed_concrete", 5, 5, 0.6),
      bindSet(innerBayWallMat, "corrugated_iron", 5, 2.2, 1.0)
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

    if (this.ignitionActive) {
      if (this.isDragging) {
        this.skipIgnitionReveal();
      } else {
        this.ignitionElapsed += step;
        const t = Math.min(1, this.ignitionElapsed / IGNITION_DURATION_SEC);
        // Smooth ease-out cubic dolly sweep into exact hero framing
        const eased = 1 - Math.pow(1 - t, 3.0);
        const hero = CAMERA_PRESETS.hero;
        this.orbitYawDeg = IGNITION_START_POSE.yaw + (hero.yaw - IGNITION_START_POSE.yaw) * eased;
        this.orbitPitchDeg = IGNITION_START_POSE.pitch + (hero.pitch - IGNITION_START_POSE.pitch) * eased;
        this.orbitDist = IGNITION_START_POSE.dist + (hero.dist - IGNITION_START_POSE.dist) * eased;
        this.lookAtY = IGNITION_START_POSE.lookY + (hero.lookY - IGNITION_START_POSE.lookY) * eased;

        if (this.lastGraphicsPreset !== "low") {
          const lightT = Math.min(1, Math.max(0, (t - 0.08) / 0.65));
          const lightEase = lightT * lightT * (3 - 2 * lightT);
          const profile = isVisualFeatureEnabled(this.visualFeatures, 3)
            ? HERO_GARAGE_LIGHTING
            : BASELINE_GARAGE_LIGHTING;
          this.keyLight.intensity = profile.sunIntensity * (0.36 + 0.64 * lightEase);
          if (this.rimLight) this.rimLight.intensity = profile.rimIntensity * (0.42 + 0.58 * lightEase);
        }

        if (t >= 1) {
          this.ignitionActive = false;
          this.restoreLightingIntensities();
        }
      }
    } else if (this.targetPose) {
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
