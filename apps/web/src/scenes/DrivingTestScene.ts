import * as pc from "playcanvas";
import {
  COLOR_PALETTE,
  CollisionCooldownTracker,
  VEHICLE_IDS,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  getVehicleConfig,
  resetVehicleState,
  resolveArenaBounds,
  resolveStaticObstacle,
  resolveVehicleCollision,
  stepVehicleSimulation,
  type ArenaBounds,
  type ObstacleBox,
  type VehicleDefinition,
  type VehicleId,
  type VehicleSimState
} from "@iron-drift/shared";
import { InputManager } from "../controls/InputManager";
import { ChaseCamera } from "../camera/ChaseCamera";
import { VehicleVisual } from "../vehicles/VehicleVisual";
import { SkidMarkPool } from "../rendering/SkidMarkPool";
import { VehicleAudio } from "../audio/VehicleAudio";

export interface DrivingTelemetry {
  readonly vehicleId: VehicleId;
  readonly displayName: string;
  readonly role: string;
  readonly speedMs: number;
  readonly speedKmh: number;
  readonly boost: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly isDrifting: boolean;
  readonly isBoosting: boolean;
  readonly lastImpactSpeed: number;
  readonly impactFlash: boolean;
  readonly muted: boolean;
  readonly fps: number;
  readonly rendererType: string;
}

const FIXED_SIM_DT = 1 / 60;
const PROVING_GROUND_BOUNDS: ArenaBounds = {
  halfWidth: 68,
  halfDepth: 68
};

const TEST_OBSTACLES: readonly ObstacleBox[] = [
  { id: "pillar-nw", minX: -24, maxX: -18, minY: 0, maxY: 6, minZ: -24, maxZ: -18 },
  { id: "pillar-ne", minX: 18, maxX: 24, minY: 0, maxY: 6, minZ: -24, maxZ: -18 },
  { id: "pillar-sw", minX: -24, maxX: -18, minY: 0, maxY: 6, minZ: 18, maxZ: 24 },
  { id: "pillar-se", minX: 18, maxX: 24, minY: 0, maxY: 6, minZ: 18, maxZ: 24 },
  { id: "barrier-n", minX: -8, maxX: 8, minY: 0, maxY: 2.8, minZ: -38, maxZ: -34 }
];

function makeMat(hex: string, metalness: number, gloss: number): pc.StandardMaterial {
  const mat = new pc.StandardMaterial();
  mat.diffuse = new pc.Color().fromString(hex);
  mat.metalness = metalness;
  mat.gloss = gloss;
  mat.useMetalness = true;
  mat.update();
  return mat;
}

interface DummyRig {
  state: VehicleSimState;
  config: VehicleDefinition;
  visual: VehicleVisual;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
}

/**
 * Phase 1 standalone driving prototype scene (no networking / no combat damage).
 * Decouples fixed-timestep physics from PlayCanvas rendering.
 */
export class DrivingTestScene {
  private readonly app: pc.Application;
  private readonly rendererType: string;
  private readonly input: InputManager;
  private readonly chaseCamera: ChaseCamera;
  private readonly skidMarks: SkidMarkPool;
  private readonly audio: VehicleAudio;
  private readonly cooldowns = new CollisionCooldownTracker();
  private readonly scratch = createSimulationScratch();
  private readonly dummyInput = createEmptyInput();
  private readonly materials: pc.StandardMaterial[] = [];

  private activeConfig: VehicleDefinition;
  private playerState: VehicleSimState;
  private playerVisual: VehicleVisual;
  private readonly dummies: DummyRig[] = [];

  private simAccumulator = 0;
  private simTime = 0;
  private lastImpactSpeed = 0;
  private impactFlashTimer = 0;
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;

  private readonly onResize: () => void;
  private readonly onTelemetry: (telemetry: DrivingTelemetry) => void;

  constructor(canvas: HTMLCanvasElement, onTelemetry: (telemetry: DrivingTelemetry) => void) {
    this.onTelemetry = onTelemetry;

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
    this.app = app;

    app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(pc.RESOLUTION_AUTO);

    this.onResize = () => app.resizeCanvas();
    window.addEventListener("resize", this.onResize);

    this.rendererType = app.graphicsDevice.isWebGL2
      ? "WebGL 2"
      : app.graphicsDevice.isWebGPU
        ? "WebGPU"
        : "WebGL";

    this.buildEnvironment();

    this.chaseCamera = new ChaseCamera(app, COLOR_PALETTE.background);
    this.skidMarks = new SkidMarkPool(app, 180);
    this.audio = new VehicleAudio();

    this.input = new InputManager({
      onSelectVehicle: (index) => {
        const nextId = VEHICLE_IDS[index];
        if (nextId) this.selectVehicle(nextId);
      },
      onReset: () => this.resetScene(),
      onToggleMute: () => {
        this.audio.toggleMute();
      }
    });

    // Spawn player in BRUISER by default
    this.activeConfig = getVehicleConfig("bruiser");
    this.playerState = createVehicleState("player", this.activeConfig, 0, 0, 14, 0);
    this.playerVisual = new VehicleVisual(app, "player-vehicle", this.activeConfig, false);

    // Two stationary target vehicles for testing mass-weighted knockback & collision
    this.spawnDummy("dummy-viper", "viper", -10, -8, Math.PI * 0.15);
    this.spawnDummy("dummy-titan", "titan", 10, -10, -Math.PI * 0.25);

    this.chaseCamera.snapTo(this.playerState, this.activeConfig);

    app.on("update", this.onUpdate, this);
    app.start();
  }

  private spawnDummy(
    id: string,
    vehicleId: VehicleId,
    x: number,
    z: number,
    yaw: number
  ): void {
    const config = getVehicleConfig(vehicleId);
    const state = createVehicleState(id, config, x, 0, z, yaw);
    const visual = new VehicleVisual(this.app, id, config, true);
    visual.sync(state, false, 0);
    this.dummies.push({ state, config, visual, spawnX: x, spawnZ: z, spawnYaw: yaw });
  }

  private buildEnvironment(): void {
    const app = this.app;

    // Industrial atmospheric lighting
    app.scene.ambientLight = new pc.Color(0.28, 0.3, 0.34);

    const keyLight = new pc.Entity("key-light");
    keyLight.addComponent("light", {
      type: "directional",
      color: new pc.Color(1.0, 0.89, 0.76),
      intensity: 1.9,
      castShadows: false
    });
    keyLight.setEulerAngles(46, 36, 0);
    app.root.addChild(keyLight);

    const rimLight = new pc.Entity("rim-light");
    rimLight.addComponent("light", {
      type: "directional",
      color: new pc.Color().fromString(COLOR_PALETTE.secondary),
      intensity: 0.7,
      castShadows: false
    });
    rimLight.setEulerAngles(32, -145, 0);
    app.root.addChild(rimLight);

    // Asphalt/concrete proving ground floor
    const floorMat = makeMat("#202428", 0.18, 0.26);
    const lineMat = makeMat("#353C42", 0.15, 0.2);
    const accentLineMat = makeMat(COLOR_PALETTE.primary, 0.25, 0.4);
    const wallMat = makeMat("#1B2024", 0.6, 0.35);
    const pillarMat = makeMat("#2A3036", 0.55, 0.38);
    this.materials.push(floorMat, lineMat, accentLineMat, wallMat, pillarMat);

    const width = PROVING_GROUND_BOUNDS.halfWidth * 2;
    const depth = PROVING_GROUND_BOUNDS.halfDepth * 2;

    const floor = new pc.Entity("floor");
    floor.addComponent("render", { type: "plane", material: floorMat });
    floor.setLocalScale(width, 1, depth);
    app.root.addChild(floor);

    // Subtle distance grid strips so speed & drifting motion read vividly
    for (let p = -60; p <= 60; p += 15) {
      const stripX = new pc.Entity(`grid-x-${p}`);
      stripX.addComponent("render", {
        type: "plane",
        material: p === 0 ? accentLineMat : lineMat
      });
      stripX.setPosition(0, 0.015, p);
      stripX.setLocalScale(width, 1, p === 0 ? 0.35 : 0.18);
      app.root.addChild(stripX);

      const stripZ = new pc.Entity(`grid-z-${p}`);
      stripZ.addComponent("render", {
        type: "plane",
        material: p === 0 ? accentLineMat : lineMat
      });
      stripZ.setPosition(p, 0.015, 0);
      stripZ.setLocalScale(p === 0 ? 0.35 : 0.18, 1, depth);
      app.root.addChild(stripZ);
    }

    // Perimeter containment walls
    const wallH = 4.2;
    const wallThick = 2.0;
    const hw = PROVING_GROUND_BOUNDS.halfWidth;
    const hd = PROVING_GROUND_BOUNDS.halfDepth;
    const wallDefs: Array<[string, number, number, number, number]> = [
      ["wall-n", 0, -hd - wallThick * 0.5, width + wallThick * 2, wallThick],
      ["wall-s", 0, hd + wallThick * 0.5, width + wallThick * 2, wallThick],
      ["wall-w", -hw - wallThick * 0.5, 0, wallThick, depth],
      ["wall-e", hw + wallThick * 0.5, 0, wallThick, depth]
    ];
    for (const [name, x, z, sx, sz] of wallDefs) {
      const w = new pc.Entity(name);
      w.addComponent("render", { type: "box", material: wallMat });
      w.setPosition(x, wallH * 0.5, z);
      w.setLocalScale(sx, wallH, sz);
      app.root.addChild(w);

      // Top industrial hazard stripe
      const stripe = new pc.Entity(`${name}-stripe`);
      stripe.addComponent("render", { type: "box", material: accentLineMat });
      stripe.setPosition(x, wallH + 0.12, z);
      stripe.setLocalScale(sx, 0.24, sz);
      app.root.addChild(stripe);
    }

    // Test obstacle pillars & central barrier matching collision AABBs
    for (const obs of TEST_OBSTACLES) {
      const sx = obs.maxX - obs.minX;
      const sy = obs.maxY - obs.minY;
      const sz = obs.maxZ - obs.minZ;
      const cx = (obs.minX + obs.maxX) * 0.5;
      const cy = (obs.minY + obs.maxY) * 0.5;
      const cz = (obs.minZ + obs.maxZ) * 0.5;

      const entity = new pc.Entity(obs.id);
      entity.addComponent("render", { type: "box", material: pillarMat });
      entity.setPosition(cx, cy, cz);
      entity.setLocalScale(sx, sy, sz);
      app.root.addChild(entity);

      const band = new pc.Entity(`${obs.id}-band`);
      band.addComponent("render", { type: "box", material: accentLineMat });
      band.setPosition(cx, 1.15, cz);
      band.setLocalScale(sx + 0.1, 0.22, sz + 0.1);
      app.root.addChild(band);
    }
  }

  selectVehicle(vehicleId: VehicleId): void {
    if (this.activeConfig.id === vehicleId) return;
    const prev = this.playerState;
    this.activeConfig = getVehicleConfig(vehicleId);
    this.playerVisual.destroy();
    this.playerState = createVehicleState(
      "player",
      this.activeConfig,
      prev.x,
      prev.y,
      prev.z,
      prev.yaw
    );
    this.playerState.boost = prev.boost;
    this.playerVisual = new VehicleVisual(this.app, "player-vehicle", this.activeConfig, false);
    this.playerVisual.sync(this.playerState, false, 0);
  }

  resetScene(): void {
    resetVehicleState(this.playerState, this.activeConfig, 0, 0, 14, 0);
    for (const d of this.dummies) {
      resetVehicleState(d.state, d.config, d.spawnX, 0, d.spawnZ, d.spawnYaw);
      d.visual.sync(d.state, false, 0);
    }
    this.skidMarks.clear();
    this.cooldowns.clear();
    this.lastImpactSpeed = 0;
    this.impactFlashTimer = 0;
    this.chaseCamera.snapTo(this.playerState, this.activeConfig);
  }

  toggleMute(): boolean {
    return this.audio.toggleMute();
  }

  private recordImpact(closingSpeed: number): void {
    if (closingSpeed < 1.5) return;
    this.lastImpactSpeed = closingSpeed;
    this.impactFlashTimer = 0.28;
    const shakeAmount = Math.min(1.0, closingSpeed / 24);
    this.chaseCamera.addShake(shakeAmount);
    this.audio.playImpact(closingSpeed);
  }

  private stepFixedPhysics(dt: number): void {
    this.simTime += dt;
    const currentInput = this.input.sample();

    stepVehicleSimulation(
      this.playerState,
      currentInput,
      this.activeConfig,
      dt,
      this.scratch
    );

    const playerRadius = this.activeConfig.dimensions.collisionRadius;
    const boundEvt = resolveArenaBounds(
      this.playerState,
      playerRadius,
      PROVING_GROUND_BOUNDS,
      this.simTime
    );
    if (boundEvt) this.recordImpact(boundEvt.closingSpeed);

    for (let i = 0; i < TEST_OBSTACLES.length; i++) {
      const obs = TEST_OBSTACLES[i];
      if (!obs) continue;
      const obsEvt = resolveStaticObstacle(this.playerState, playerRadius, obs, this.simTime);
      if (obsEvt) this.recordImpact(obsEvt.closingSpeed);
    }

    // Update dummy vehicles (neutral coast + bounds + collisions)
    for (let i = 0; i < this.dummies.length; i++) {
      const dummy = this.dummies[i];
      if (!dummy) continue;

      stepVehicleSimulation(
        dummy.state,
        this.dummyInput,
        dummy.config,
        dt,
        this.scratch
      );

      const hit = resolveVehicleCollision(
        this.playerState,
        this.activeConfig,
        dummy.state,
        dummy.config,
        this.simTime,
        this.cooldowns
      );
      if (hit) this.recordImpact(hit.closingSpeed);

      resolveArenaBounds(
        dummy.state,
        dummy.config.dimensions.collisionRadius,
        PROVING_GROUND_BOUNDS,
        this.simTime
      );
      for (let j = 0; j < TEST_OBSTACLES.length; j++) {
        const obs = TEST_OBSTACLES[j];
        if (!obs) continue;
        resolveStaticObstacle(
          dummy.state,
          dummy.config.dimensions.collisionRadius,
          obs,
          this.simTime
        );
      }
    }

    // Dummy-to-dummy separation
    if (this.dummies.length === 2) {
      const a = this.dummies[0];
      const b = this.dummies[1];
      if (a && b) {
        resolveVehicleCollision(a.state, a.config, b.state, b.config, this.simTime);
      }
    }

    // Skid marks during drift or hard braking above low speed
    const isHardBraking = currentInput.brake > 0.2 && this.playerState.forwardSpeed > 10;
    if (this.playerState.isDrifting || isHardBraking) {
      this.skidMarks.emitPair(
        this.playerState.x,
        this.playerState.z,
        this.playerState.yaw,
        this.activeConfig.dimensions.trackWidth,
        this.activeConfig.dimensions.wheelbase * 0.5,
        this.activeConfig.dimensions.wheelWidth,
        dt
      );
    }
  }

  private onUpdate(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.simAccumulator += dt;
    let subSteps = 0;
    while (this.simAccumulator >= FIXED_SIM_DT && subSteps < 4) {
      this.stepFixedPhysics(FIXED_SIM_DT);
      this.simAccumulator -= FIXED_SIM_DT;
      subSteps++;
    }

    if (this.impactFlashTimer > 0) {
      this.impactFlashTimer = Math.max(0, this.impactFlashTimer - dt);
    }

    const currentInput = this.input.sample();
    const isBraking = currentInput.brake > 0.1 && this.playerState.forwardSpeed > 0.5;
    this.playerVisual.sync(this.playerState, isBraking, dt);

    for (let i = 0; i < this.dummies.length; i++) {
      const dummy = this.dummies[i];
      if (dummy) dummy.visual.sync(dummy.state, false, dt);
    }

    this.chaseCamera.update(
      this.playerState,
      this.activeConfig,
      dt,
      TEST_OBSTACLES,
      PROVING_GROUND_BOUNDS
    );
    this.audio.update(this.playerState, this.activeConfig);

    // FPS measurement
    this.fpsAccumTime += rawDt;
    this.fpsFrameCount++;
    if (this.fpsAccumTime >= 0.5) {
      this.currentFps = Math.round(this.fpsFrameCount / this.fpsAccumTime);
      this.fpsAccumTime = 0;
      this.fpsFrameCount = 0;
    }

    // Emit HUD snapshot ~20 Hz to keep DOM updates cheap
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.onTelemetry({
        vehicleId: this.activeConfig.id,
        displayName: this.activeConfig.displayName,
        role: this.activeConfig.role,
        speedMs: this.playerState.speed,
        speedKmh: Math.round(this.playerState.speed * 3.6),
        boost: this.playerState.boost,
        hp: this.playerState.hp,
        maxHp: this.playerState.maxHp,
        isDrifting: this.playerState.isDrifting,
        isBoosting: this.playerState.isBoosting,
        lastImpactSpeed: this.lastImpactSpeed,
        impactFlash: this.impactFlashTimer > 0,
        muted: this.audio.isMuted,
        fps: this.currentFps,
        rendererType: this.rendererType
      });
    }
  }

  destroy(): void {
    window.removeEventListener("resize", this.onResize);
    this.app.off("update", this.onUpdate, this);
    this.input.destroy();
    this.audio.destroy();
    this.skidMarks.destroy();
    this.playerVisual.destroy();
    for (const d of this.dummies) {
      d.visual.destroy();
    }
    this.chaseCamera.destroy();
    for (const mat of this.materials) {
      mat.destroy();
    }
    this.app.destroy();
  }
}
