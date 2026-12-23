import * as pc from "playcanvas";
import { COLOR_PALETTE } from "@iron-drift/shared";

export interface EngineInstance {
  readonly app: pc.Application;
  readonly rendererType: string;
  destroy: () => void;
}

function hexToColor(hex: string): pc.Color {
  return new pc.Color().fromString(hex);
}

/**
 * Initializes the PlayCanvas Application for the Phase 0 foundation scene.
 * Uses WebGL 2 as the compatibility baseline with optional WebGPU left off
 * by default until device-matrix verification in later phases.
 */
export function createFoundationEngine(canvas: HTMLCanvasElement): EngineInstance {
  const app = new pc.Application(canvas, {
    graphicsDeviceOptions: {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preferWebGpu: false
    },
    mouse: new pc.Mouse(canvas),
    touch: new pc.TouchDevice(canvas),
    keyboard: new pc.Keyboard(window)
  });

  app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);

  const onResize = () => {
    app.resizeCanvas();
  };
  window.addEventListener("resize", onResize);

  // Industrial ambient lighting baseline
  app.scene.ambientLight = new pc.Color(0.22, 0.24, 0.27);

  // Camera
  const cameraEntity = new pc.Entity("foundation-camera");
  cameraEntity.addComponent("camera", {
    clearColor: hexToColor(COLOR_PALETTE.background),
    fov: 60,
    nearClip: 0.1,
    farClip: 500
  });
  cameraEntity.setPosition(0, 4.2, 9.5);
  cameraEntity.lookAt(0, 0.8, 0);
  app.root.addChild(cameraEntity);

  // Warm industrial key light
  const keyLight = new pc.Entity("key-light");
  keyLight.addComponent("light", {
    type: "directional",
    color: new pc.Color(1.0, 0.86, 0.72),
    intensity: 1.8,
    castShadows: false
  });
  keyLight.setEulerAngles(48, 35, 0);
  app.root.addChild(keyLight);

  // Cool steel rim light
  const rimLight = new pc.Entity("rim-light");
  rimLight.addComponent("light", {
    type: "directional",
    color: hexToColor(COLOR_PALETTE.secondary),
    intensity: 0.75,
    castShadows: false
  });
  rimLight.setEulerAngles(30, -145, 0);
  app.root.addChild(rimLight);

  // Matte steel floor plate
  const floorMaterial = new pc.StandardMaterial();
  floorMaterial.diffuse = hexToColor(COLOR_PALETTE.surface);
  floorMaterial.metalness = 0.65;
  floorMaterial.gloss = 0.35;
  floorMaterial.useMetalness = true;
  floorMaterial.update();

  const floor = new pc.Entity("foundation-floor");
  floor.addComponent("render", {
    type: "plane",
    material: floorMaterial
  });
  floor.setLocalScale(40, 1, 40);
  app.root.addChild(floor);

  // Accent ring beneath the test monolith
  const ringMaterial = new pc.StandardMaterial();
  ringMaterial.diffuse = hexToColor(COLOR_PALETTE.primary);
  ringMaterial.emissive = hexToColor(COLOR_PALETTE.primary);
  ringMaterial.emissiveIntensity = 0.65;
  ringMaterial.metalness = 0.8;
  ringMaterial.gloss = 0.6;
  ringMaterial.useMetalness = true;
  ringMaterial.update();

  const ring = new pc.Entity("foundation-ring");
  ring.addComponent("render", {
    type: "torus",
    material: ringMaterial
  });
  ring.setPosition(0, 0.08, 0);
  ring.setLocalScale(3.6, 0.35, 3.6);
  app.root.addChild(ring);

  // Industrial monolith (verifies 3D mesh, PBR material, lighting, and update loop)
  const monolithMaterial = new pc.StandardMaterial();
  monolithMaterial.diffuse = new pc.Color(0.2, 0.22, 0.25);
  monolithMaterial.metalness = 0.85;
  monolithMaterial.gloss = 0.52;
  monolithMaterial.useMetalness = true;
  monolithMaterial.update();

  const monolith = new pc.Entity("foundation-monolith");
  monolith.addComponent("render", {
    type: "box",
    material: monolithMaterial
  });
  monolith.setPosition(0, 1.35, 0);
  monolith.setLocalScale(2.1, 1.4, 3.2);
  app.root.addChild(monolith);

  const trim = new pc.Entity("foundation-trim");
  trim.addComponent("render", {
    type: "box",
    material: ringMaterial
  });
  trim.setPosition(0, 0.55, 0);
  trim.setLocalScale(1.04, 0.08, 1.02);
  monolith.addChild(trim);

  // Continuous fixed-rate visual rotation (Phase 0 smoke test only)
  app.on("update", (dt: number) => {
    monolith.rotate(0, dt * 18, 0);
  });

  app.start();

  const rendererType = app.graphicsDevice.isWebGL2
    ? "WebGL 2"
    : app.graphicsDevice.isWebGPU
      ? "WebGPU"
      : "WebGL";

  return {
    app,
    rendererType,
    destroy: () => {
      window.removeEventListener("resize", onResize);
      app.destroy();
    }
  };
}
