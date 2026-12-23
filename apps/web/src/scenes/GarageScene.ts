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
  loadAndGenerateEnvAtlas,
  setEnvironmentAtlas
} from "../rendering/RenderPipeline";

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

/**
 * Cinematic 3D industrial garage showroom powering Home, Garage, and Loadout views.
 * Features a rotating hydraulic turntable, hangar columns, overhead lightbars,
 * drag-to-orbit camera controls, wheel zoom, and live cosmetic previewing.
 */
export class GarageScene {
  private readonly app: pc.Application;
  private readonly canvas: HTMLCanvasElement;
  private readonly assetLoader: AssetLoader;
  private readonly camera: pc.Entity;
  private readonly keyLight: pc.LightComponent;
  private readonly turntable: pc.Entity;
  private readonly materials: pc.StandardMaterial[] = [];
  private envAtlasTex: pc.Texture | null = null;
  private destroyed = false;

  private vehicleVisual: VehicleVisual | null = null;
  private currentLoadout: VehicleLoadout;
  private exhaustPreview = false;

  private orbitYawDeg = 32;
  private orbitPitchDeg = 16;
  private orbitDist = 8.4;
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

    // Hangar lighting & dark industrial atmosphere
    app.scene.ambientLight = new pc.Color(0.24, 0.27, 0.31);
    app.scene.fog.type = pc.FOG_EXP2;
    app.scene.fog.color.set(0.055, 0.06, 0.068);
    app.scene.fog.density = 0.022;

    this.camera = new pc.Entity("garage-camera");
    this.camera.addComponent("camera", {
      clearColor: new pc.Color().fromString(COLOR_PALETTE.background),
      fov: 48,
      nearClip: 0.2,
      farClip: 120
    });
    app.root.addChild(this.camera);

    const floorMat = makeMat("#16191D", 0.55, 0.52);
    const steelMat = makeMat("#22272D", 0.85, 0.6);
    const wallMat = makeMat("#191C20", 0.45, 0.28);
    const orangeBar = makeMat(COLOR_PALETTE.primary, 0.1, 0.8, COLOR_PALETTE.primary, 2.2);
    const cyanBar = makeMat(COLOR_PALETTE.secondary, 0.1, 0.8, COLOR_PALETTE.secondary, 1.9);
    const warmLightMat = makeMat("#FFF0D8", 0.1, 0.9, "#FFE3B8", 2.8);
    this.materials.push(floorMat, steelMat, wallMat, orangeBar, cyanBar, warmLightMat);

    // Garage floor
    const floor = new pc.Entity("garage-floor");
    floor.addComponent("render", { type: "plane", material: floorMat });
    floor.setLocalScale(56, 1, 56);
    app.root.addChild(floor);

    // Circular hydraulic turntable
    this.turntable = new pc.Entity("garage-turntable");
    app.root.addChild(this.turntable);

    const deck = new pc.Entity("turntable-deck");
    deck.addComponent("render", { type: "cylinder", material: steelMat });
    deck.setPosition(0, 0.14, 0);
    deck.setLocalScale(8.2, 0.28, 8.2);
    this.turntable.addChild(deck);

    const ring = new pc.Entity("turntable-ring");
    ring.addComponent("render", { type: "torus", material: orangeBar });
    ring.setPosition(0, 0.26, 0);
    ring.setLocalScale(4.2, 0.14, 4.2);
    this.turntable.addChild(ring);

    // Industrial hangar columns & back wall
    const backWall = new pc.Entity("hangar-back");
    backWall.addComponent("render", { type: "box", material: wallMat });
    backWall.setPosition(0, 7, -14);
    backWall.setLocalScale(38, 14, 1.2);
    app.root.addChild(backWall);

    for (let i = -2; i <= 2; i++) {
      const col = new pc.Entity(`hangar-col-${i}`);
      col.addComponent("render", { type: "box", material: steelMat });
      col.setPosition(i * 7.5, 6.5, -13.1);
      col.setLocalScale(1.1, 13, 1.1);
      app.root.addChild(col);
    }

    // Overhead studio lightbars + warm key + cyan rim light
    const lightBarA = new pc.Entity("lightbar-warm");
    lightBarA.addComponent("render", { type: "box", material: warmLightMat });
    lightBarA.setPosition(0, 7.6, 2.2);
    lightBarA.setLocalScale(9.5, 0.18, 0.45);
    app.root.addChild(lightBarA);

    const lightBarB = new pc.Entity("lightbar-cyan");
    lightBarB.addComponent("render", { type: "box", material: cyanBar });
    lightBarB.setPosition(0, 6.8, -6.5);
    lightBarB.setLocalScale(11, 0.14, 0.35);
    app.root.addChild(lightBarB);

    const key = new pc.Entity("garage-key");
    key.addComponent("light", {
      type: "directional",
      color: new pc.Color(1.0, 0.9, 0.78),
      intensity: 2.1,
      castShadows: false
    });
    key.setEulerAngles(48, 32, 0);
    app.root.addChild(key);
    const keyComp = key.light;
    if (!keyComp) {
      throw new Error("Failed to attach garage key light");
    }
    this.keyLight = keyComp;

    const rim = new pc.Entity("garage-rim");
    rim.addComponent("light", {
      type: "directional",
      color: new pc.Color().fromString(COLOR_PALETTE.secondary),
      intensity: 1.15,
      castShadows: false
    });
    rim.setEulerAngles(24, -155, 0);
    app.root.addChild(rim);

    // Warm spot right over the turntable
    const overhead = new pc.Entity("garage-overhead");
    overhead.addComponent("light", {
      type: "point",
      color: new pc.Color(1.0, 0.88, 0.72),
      intensity: 3.2,
      range: 22,
      castShadows: false
    });
    overhead.setPosition(0, 6.6, 1.0);
    app.root.addChild(overhead);

    // Camera orbit pointer listeners
    this.onResize = () => app.resizeCanvas();
    this.onPointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) return;
      this.isDragging = true;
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
      this.orbitPitchDeg = Math.max(8, Math.min(48, this.orbitPitchDeg + dy * 0.28));
      this.idleTimer = 0;
    };
    this.onPointerUp = () => {
      this.isDragging = false;
    };
    this.onWheel = (e: WheelEvent) => {
      if (e.target !== canvas) return;
      this.orbitDist = Math.max(5.5, Math.min(13.5, this.orbitDist + e.deltaY * 0.004));
      this.idleTimer = 0;
    };

    window.addEventListener("resize", this.onResize);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: true });

    this.applyLoadout(initialLoadout);
    applyRenderPipelinePreset(this.app, {
      preset: "high",
      exposure: 1.35,
      camera: this.camera.camera,
      primaryLight: this.keyLight,
      maxShadowDistance: 28
    });
    void loadAndGenerateEnvAtlas(this.assetLoader, "hdri-garage-studio").then((atlas) => {
      if (this.destroyed || !atlas) {
        atlas?.destroy();
        return;
      }
      this.envAtlasTex = atlas;
      setEnvironmentAtlas(this.app, atlas, 1.3);
    });
    app.on("update", this.onUpdate, this);
    app.start();
  }

  applyLoadout(loadout: VehicleLoadout): void {
    const vehicleChanged = !this.vehicleVisual || this.currentLoadout.vehicleId !== loadout.vehicleId;
    this.currentLoadout = { ...loadout };

    if (vehicleChanged) {
      this.vehicleVisual?.destroy();
      const cfg = getVehicleConfig(loadout.vehicleId);
      const visual = new VehicleVisual(this.app, "garage-vehicle", cfg, false, this.assetLoader);
      visual.root.reparent(this.turntable);
      visual.root.setLocalPosition(0, 0.28, 0);
      visual.root.setLocalEulerAngles(0, 18, 0);
      this.vehicleVisual = visual;
    }

    this.vehicleVisual?.applyLoadout(loadout);
    this.vehicleVisual?.setExhaustPreview(this.exhaustPreview);
  }

  setExhaustPreview(active: boolean): void {
    this.exhaustPreview = active;
    this.vehicleVisual?.setExhaustPreview(active);
  }

  applySettings(settings: ControlSettings): void {
    const cfg = applyRenderPipelinePreset(this.app, {
      preset: settings.graphicsPreset,
      exposure: 1.35,
      camera: this.camera.camera,
      primaryLight: this.keyLight,
      maxShadowDistance: 28
    });
    setEnvironmentAtlas(this.app, cfg.useEnvAtlas ? this.envAtlasTex : null, 1.3);
    this.vehicleVisual?.setGraphicsPreset(settings.graphicsPreset);
  }

  private onUpdate(dt: number): void {
    const step = Math.min(0.05, Math.max(0.001, dt));

    if (!this.isDragging) {
      this.idleTimer += step;
      if (this.idleTimer > 2.2) {
        this.turntable.rotate(0, step * 11, 0);
      }
    }

    const yawRad = (this.orbitYawDeg * Math.PI) / 180;
    const pitchRad = (this.orbitPitchDeg * Math.PI) / 180;
    const r = this.orbitDist;
    const cx = Math.sin(yawRad) * Math.cos(pitchRad) * r;
    const cy = 1.05 + Math.sin(pitchRad) * r;
    const cz = Math.cos(yawRad) * Math.cos(pitchRad) * r;

    this.camera.setPosition(cx, cy, cz);
    this.camera.lookAt(0, 1.05, 0);

    if (this.exhaustPreview) {
      this.vehicleVisual?.setExhaustPreview(true);
    }
  }

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.app.off("update", this.onUpdate, this);
    this.vehicleVisual?.destroy();
    setEnvironmentAtlas(this.app, null, 1.0);
    this.envAtlasTex?.destroy();
    this.envAtlasTex = null;
    this.assetLoader.dispose();
    for (const m of this.materials) m.destroy();
    this.app.destroy();
  }
}
