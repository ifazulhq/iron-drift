import * as pc from "playcanvas";
import {
  BoostPadTracker,
  COLOR_PALETTE,
  CollisionCooldownTracker,
  FOUNDRY_CAMERA_OBSTACLES,
  FOUNDRY_PIT_LAYOUT,
  FurnaceStateMachine,
  VEHICLE_IDS,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  getVehicleConfig,
  resetVehicleState,
  resolveFoundryCollisions,
  resolveVehicleCollision,
  sampleFoundryElevation,
  stepVehicleSimulation,
  type ArenaBounds,
  type FurnacePhase,
  type VehicleDefinition,
  type VehicleId,
  type VehicleSimState
} from "@iron-drift/shared";
import { FoundryPitBuilder, type FoundryArenaStats } from "../arena/FoundryPitBuilder";
import { InputManager } from "../controls/InputManager";
import { ChaseCamera } from "../camera/ChaseCamera";
import { VehicleVisual } from "../vehicles/VehicleVisual";
import { SkidMarkPool } from "../rendering/SkidMarkPool";
import { VehicleAudio } from "../audio/VehicleAudio";

export interface ArenaTelemetry {
  readonly vehicleId: VehicleId;
  readonly displayName: string;
  readonly role: string;
  readonly speedMs: number;
  readonly speedKmh: number;
  readonly elevationM: number;
  readonly boost: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly isDrifting: boolean;
  readonly isBoosting: boolean;
  readonly lastImpactSpeed: number;
  readonly impactFlash: boolean;
  readonly boostPadFlash: boolean;
  readonly furnacePhase: FurnacePhase;
  readonly furnaceCountdown: number;
  readonly inFurnaceHazard: boolean;
  readonly muted: boolean;
  readonly fps: number;
  readonly rendererType: string;
  readonly arenaStats: FoundryArenaStats;
}

const FIXED_SIM_DT = 1 / 60;
const CAMERA_BOUNDS: ArenaBounds = {
  halfWidth: FOUNDRY_PIT_LAYOUT.apothem - 0.5,
  halfDepth: FOUNDRY_PIT_LAYOUT.apothem - 0.5
};

interface DummyRig {
  state: VehicleSimState;
  config: VehicleDefinition;
  visual: VehicleVisual;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
}

/**
 * Phase 2 playable scene inside THE FOUNDRY PIT (140m x 140m octagonal arena).
 * Combines shared vehicle physics, arena collision/elevation, boost pads,
 * 45-second furnace hazard cycle, safe spawn placement, and pooled visuals.
 */
export class FoundryArenaScene {
  private readonly app: pc.Application;
  private readonly rendererType: string;
  private readonly arena: FoundryPitBuilder;
  private readonly input: InputManager;
  private readonly chaseCamera: ChaseCamera;
  private readonly skidMarks: SkidMarkPool;
  private readonly audio: VehicleAudio;
  private readonly cooldowns = new CollisionCooldownTracker();
  private readonly boostPads = new BoostPadTracker();
  private readonly furnace = new FurnaceStateMachine();
  private readonly scratch = createSimulationScratch();
  private readonly dummyInput = createEmptyInput();

  private activeConfig: VehicleDefinition;
  private playerState: VehicleSimState;
  private playerVisual: VehicleVisual;
  private readonly dummies: DummyRig[] = [];

  private simAccumulator = 0;
  private simTime = 0;
  private lastImpactSpeed = 0;
  private impactFlashTimer = 0;
  private boostPadFlashTimer = 0;
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;

  private readonly onResize: () => void;
  private readonly onFurnaceKey: (event: KeyboardEvent) => void;
  private readonly onTelemetry: (telemetry: ArenaTelemetry) => void;

  constructor(canvas: HTMLCanvasElement, onTelemetry: (telemetry: ArenaTelemetry) => void) {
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

    this.onFurnaceKey = (event: KeyboardEvent) => {
      if (event.code === "KeyF" && !event.repeat) {
        this.triggerFurnaceWarning();
      }
    };
    window.addEventListener("keydown", this.onFurnaceKey);

    this.rendererType = app.graphicsDevice.isWebGL2
      ? "WebGL 2"
      : app.graphicsDevice.isWebGPU
        ? "WebGPU"
        : "WebGL";

    this.arena = new FoundryPitBuilder(app);
    this.chaseCamera = new ChaseCamera(app, COLOR_PALETTE.background);
    this.skidMarks = new SkidMarkPool(app, 200);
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

    const spawn = FOUNDRY_PIT_LAYOUT.spawnPoints[0];
    this.activeConfig = getVehicleConfig("bruiser");
    this.playerState = createVehicleState(
      "player",
      this.activeConfig,
      spawn?.x ?? 0,
      spawn?.y ?? 0,
      spawn?.z ?? 52,
      spawn?.yaw ?? 0
    );
    this.playerVisual = new VehicleVisual(app, "player-vehicle", this.activeConfig, false);

    // Park two dummy hulls at other valid spawn positions to test ram knockback inside the pit
    const spViper = FOUNDRY_PIT_LAYOUT.spawnPoints[1];
    const spTitan = FOUNDRY_PIT_LAYOUT.spawnPoints[4];
    this.spawnDummy("dummy-viper", "viper", spViper?.x ?? -34, spViper?.z ?? 46, spViper?.yaw ?? 0);
    this.spawnDummy("dummy-titan", "titan", spTitan?.x ?? 34, spTitan?.z ?? -46, spTitan?.yaw ?? Math.PI);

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
    const y = sampleFoundryElevation(x, z);
    const state = createVehicleState(id, config, x, y, z, yaw);
    const visual = new VehicleVisual(this.app, id, config, true);
    visual.sync(state, false, 0);
    this.dummies.push({ state, config, visual, spawnX: x, spawnZ: z, spawnYaw: yaw });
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

  triggerFurnaceWarning(): void {
    this.furnace.triggerWarningNow();
  }

  resetScene(): void {
    const sp = FOUNDRY_PIT_LAYOUT.spawnPoints[0];
    resetVehicleState(
      this.playerState,
      this.activeConfig,
      sp?.x ?? 0,
      sp?.y ?? 0,
      sp?.z ?? 52,
      sp?.yaw ?? 0
    );
    for (let i = 0; i < this.dummies.length; i++) {
      const d = this.dummies[i];
      if (!d) continue;
      resetVehicleState(d.state, d.config, d.spawnX, 0, d.spawnZ, d.spawnYaw);
      d.visual.sync(d.state, false, 0);
    }
    this.furnace.reset();
    this.boostPads.clear();
    this.skidMarks.clear();
    this.cooldowns.clear();
    this.lastImpactSpeed = 0;
    this.impactFlashTimer = 0;
    this.boostPadFlashTimer = 0;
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
    const hitEvt = resolveFoundryCollisions(this.playerState, playerRadius, this.simTime, dt);
    if (hitEvt) this.recordImpact(hitEvt.closingSpeed);

    // East & West boost pads
    const pad = this.boostPads.tryActivate(
      this.playerState,
      this.activeConfig.boostSpeed,
      this.simTime
    );
    if (pad) {
      this.boostPadFlashTimer = 0.45;
      this.chaseCamera.addShake(0.22);
    }

    // Furnace 45s cycle & 30 DPS hazard damage preview
    this.furnace.update(dt);
    const hazardDmg = this.furnace.computeDamage(this.playerState, dt);
    if (hazardDmg > 0) {
      this.playerState.hp = Math.max(0, this.playerState.hp - hazardDmg);
      this.chaseCamera.addShake(0.08);
    }

    // Update parked dummies inside the arena
    for (let i = 0; i < this.dummies.length; i++) {
      const dummy = this.dummies[i];
      if (!dummy) continue;

      stepVehicleSimulation(dummy.state, this.dummyInput, dummy.config, dt, this.scratch);

      const vHit = resolveVehicleCollision(
        this.playerState,
        this.activeConfig,
        dummy.state,
        dummy.config,
        this.simTime,
        this.cooldowns
      );
      if (vHit) this.recordImpact(vHit.closingSpeed);

      resolveFoundryCollisions(
        dummy.state,
        dummy.config.dimensions.collisionRadius,
        this.simTime,
        dt
      );
    }

    // Skid marks on ground, ramps, and central platform
    const isHardBraking = currentInput.brake > 0.2 && this.playerState.forwardSpeed > 10;
    if (this.playerState.isDrifting || isHardBraking) {
      this.skidMarks.emitPair(
        this.playerState.x,
        this.playerState.z,
        this.playerState.yaw,
        this.activeConfig.dimensions.trackWidth,
        this.activeConfig.dimensions.wheelbase * 0.5,
        this.activeConfig.dimensions.wheelWidth,
        dt,
        this.playerState.y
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
    if (this.boostPadFlashTimer > 0) {
      this.boostPadFlashTimer = Math.max(0, this.boostPadFlashTimer - dt);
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
      FOUNDRY_CAMERA_OBSTACLES,
      CAMERA_BOUNDS
    );

    const fStatus = this.furnace.getStatus();
    this.arena.update(fStatus, this.chaseCamera.entity.getPosition(), dt);
    this.audio.update(this.playerState, this.activeConfig);

    this.fpsAccumTime += rawDt;
    this.fpsFrameCount++;
    if (this.fpsAccumTime >= 0.5) {
      this.currentFps = Math.round(this.fpsFrameCount / this.fpsAccumTime);
      this.fpsAccumTime = 0;
      this.fpsFrameCount = 0;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.onTelemetry({
        vehicleId: this.activeConfig.id,
        displayName: this.activeConfig.displayName,
        role: this.activeConfig.role,
        speedMs: this.playerState.speed,
        speedKmh: Math.round(this.playerState.speed * 3.6),
        elevationM: this.playerState.y,
        boost: this.playerState.boost,
        hp: this.playerState.hp,
        maxHp: this.playerState.maxHp,
        isDrifting: this.playerState.isDrifting,
        isBoosting: this.playerState.isBoosting,
        lastImpactSpeed: this.lastImpactSpeed,
        impactFlash: this.impactFlashTimer > 0,
        boostPadFlash: this.boostPadFlashTimer > 0,
        furnacePhase: fStatus.phase,
        furnaceCountdown:
          fStatus.phase === "ACTIVE" ? fStatus.timeRemainingInPhase : fStatus.timeUntilActive,
        inFurnaceHazard:
          fStatus.phase === "ACTIVE" && this.furnace.isVehicleInsideHazard(this.playerState),
        muted: this.audio.isMuted,
        fps: this.currentFps,
        rendererType: this.rendererType,
        arenaStats: this.arena.stats
      });
    }
  }

  destroy(): void {
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onFurnaceKey);
    this.app.off("update", this.onUpdate, this);
    this.input.destroy();
    this.audio.destroy();
    this.skidMarks.destroy();
    this.playerVisual.destroy();
    for (const d of this.dummies) {
      d.visual.destroy();
    }
    this.arena.destroy();
    this.chaseCamera.destroy();
    this.app.destroy();
  }
}
