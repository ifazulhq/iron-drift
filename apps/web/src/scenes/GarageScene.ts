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

    // Right side: Two-post hydraulic lift frame hint
    addBox("lift-post-l", hazardYellowMat, 7.6, 2.1, -6.2, 0.36, 4.2, 0.36, 0, -18, 0, true, true);
    addBox("lift-post-r", hazardYellowMat, 10.6, 2.1, -5.2, 0.36, 4.2, 0.36, 0, -18, 0, true, true);
    addBox("lift-crossbar", darkSteelMat, 9.1, 4.25, -5.7, 3.5, 0.24, 0.24, 0, -18, 0);

    // Safety cones flanking bay entrance
    const conePositions: ReadonlyArray<[number, number]> = [
      [-4.4, -10.2],
      [4.5, -10.5]
    ];
    conePositions.forEach(([x, z], idx) => {
      const c = new pc.Entity(`cone-${idx}`);
      c.addComponent("render", { type: "cone", material: orangeBar, castShadows: true });
      c.setPosition(x, 0.34, z);
      c.setLocalScale(0.38, 0.68, 0.38);
      app.root.addChild(c);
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
