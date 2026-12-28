import * as pc from "playcanvas";
import type { ControlSettings } from "@iron-drift/ui";
import {
  ABILITY_CONFIGS,
  BoostPadTracker,
  CollisionCooldownTracker,
  DynamicEventController,
  FOUNDRY_CAMERA_OBSTACLES,
  FOUNDRY_PIT_LAYOUT,
  FurnaceStateMachine,
  MATCH_CONSTANTS,
  PickupManager,
  SHOCK_RAM_DAMAGE_MULTIPLIER,
  VEHICLE_IDS,
  WEAPON_CONFIGS,
  WeaponSystem,
  activateSignatureAbility,
  applyDamage,
  calculateRamDamage,
  createCombatState,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  getArenaConfig,
  getVehicleConfig,
  resetCombatState,
  resetVehicleState,
  resolveFoundryCollisions,
  resolveMovingObstacleCollisions,
  resolveVehicleCollision,
  sampleFoundryElevation,
  selectFarthestSafeSpawn,
  stepCombatTimers,
  stepVehicleSimulation,
  type ArenaBounds,
  type ArenaId,
  type CombatActor,
  type FurnacePhase,
  type VehicleCombatState,
  type VehicleDefinition,
  type VehicleId,
  type VehicleSimState,
  type WeaponId
} from "@iron-drift/shared";
import {
  FoundryPitBuilder,
  getArenaAtmosphereSettings,
  getArenaHdriAssetId,
  type FoundryArenaStats
} from "../arena/FoundryPitBuilder";
import { InputManager } from "../controls/InputManager";
import { ChaseCamera } from "../camera/ChaseCamera";
import { VehicleVisual } from "../vehicles/VehicleVisual";
import { SkidMarkPool } from "../rendering/SkidMarkPool";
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
import { AdaptiveQualityScaler } from "../rendering/AdaptiveQuality";
import { PlanarReflectionSystem } from "../rendering/PlanarReflection";
import { getSpecialtyShaderConfig } from "../rendering/SpecialtyShaders";
import { BiomeWeatherVolume, TireSprayPool } from "../rendering/BiomeWeather";
import {
  ProximityLightPool,
  type DynamicLightRequest
} from "../rendering/ProximityLightPool";
import { VehicleAudio } from "../audio/VehicleAudio";
import { CombatAudio } from "../audio/CombatAudio";
import { CombatVfxPool, getWeaponVisualAccentHex } from "../combat/CombatVfxPool";

export interface TargetStatusSnapshot {
  readonly id: string;
  readonly label: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly alive: boolean;
  readonly slowed: boolean;
}

export interface CombatTelemetry {
  readonly arenaId: ArenaId;
  readonly vehicleId: VehicleId;
  readonly displayName: string;
  readonly role: string;
  readonly speedMs: number;
  readonly speedKmh: number;
  readonly elevationM: number;
  readonly boost: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly alive: boolean;
  readonly score: number;
  readonly kills: number;
  readonly specialWeapon: WeaponId | null;
  readonly specialWeaponName: string;
  readonly abilityName: string;
  readonly abilityCooldown: number;
  readonly abilityMaxCooldown: number;
  readonly abilityActive: boolean;
  readonly slowed: boolean;
  readonly invulnerable: boolean;
  readonly isDrifting: boolean;
  readonly isBoosting: boolean;
  readonly hitMarkerFlash: boolean;
  readonly damageFlash: boolean;
  readonly impactFlash: boolean;
  readonly lastImpactSpeed: number;
  readonly boostPadFlash: boolean;
  readonly killFeedText: string | null;
  readonly furnacePhase: FurnacePhase;
  readonly furnaceCountdown: number;
  readonly inFurnaceHazard: boolean;
  readonly targets: readonly TargetStatusSnapshot[];
  readonly muted: boolean;
  readonly fps: number;
  readonly rendererType: string;
  readonly arenaStats: FoundryArenaStats;
}

const FIXED_SIM_DT = 1 / 60;
const GRAVITY = 24;
const CAMERA_BOUNDS: ArenaBounds = {
  halfWidth: FOUNDRY_PIT_LAYOUT.apothem - 0.5,
  halfDepth: FOUNDRY_PIT_LAYOUT.apothem - 0.5
};

interface CombatEntityRig {
  id: string;
  label: string;
  config: VehicleDefinition;
  physics: VehicleSimState;
  combat: VehicleCombatState;
  visual: VehicleVisual;
  isPlayer: boolean;
  respawnTimer: number;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
}

/**
 * Phase 3 playable local combat prototype inside THE FOUNDRY PIT.
 * Wires autocannon, homing rocket, proximity mine, EMP, nano-repair,
 * signature abilities, pickups (12s respawn), ram damage, furnace burn,
 * hit markers, damage vignette, kill feed, hit-stop, wreckage, and respawns.
 */
export class FoundryCombatScene {
  private readonly app: pc.Application;
  private readonly assetLoader: AssetLoader;
  private readonly arenaId: ArenaId;
  private readonly rendererType: string;
  private envAtlasTex: pc.Texture | null = null;
  private skyboxTex: pc.Texture | null = null;
  private destroyed = false;
  private readonly arena: FoundryPitBuilder;
  private readonly input: InputManager;
  private readonly chaseCamera: ChaseCamera;
  private readonly cameraFrame: pc.CameraFrame | null;
  private readonly planarReflection: PlanarReflectionSystem | null;
  private readonly proximityLights: ProximityLightPool;
  private readonly biomeWeather: BiomeWeatherVolume;
  private readonly tireSpray: TireSprayPool;
  private readonly dynamicLightRequests: DynamicLightRequest[] = [];
  private visualFeatures: VisualFeatureState = getInitialVisualFeatures();
  private lastGraphicsPreset: ControlSettings["graphicsPreset"] = "high";
  private readonly unbindVisualHotkeys: () => void;
  private readonly skidMarks: SkidMarkPool;
  private readonly vehicleAudio: VehicleAudio;
  private readonly combatAudio: CombatAudio;
  private readonly vfx: CombatVfxPool;
  private readonly weapons = new WeaponSystem();
  private readonly pickups = new PickupManager();
  private readonly cooldowns = new CollisionCooldownTracker();
  private readonly boostPads = new BoostPadTracker();
  private readonly furnace = new FurnaceStateMachine();
  private readonly dynamicEvents: DynamicEventController;
  private readonly adaptiveQuality = new AdaptiveQualityScaler(
    typeof window !== "undefined" ? Math.min(2.0, Math.max(1.0, window.devicePixelRatio || 1)) : 1.0
  );
  private readonly scratch = createSimulationScratch();
  private readonly dummyInput = createEmptyInput();

  private playerRig: CombatEntityRig;
  private readonly targetRigs: CombatEntityRig[] = [];

  private simAccumulator = 0;
  private simTime = 0;
  private hitStopTimer = 0;
  private score = 0;
  private kills = 0;
  private lastImpactSpeed = 0;
  private impactFlashTimer = 0;
  private hitMarkerTimer = 0;
  private damageFlashTimer = 0;
  private boostPadFlashTimer = 0;
  private killFeedText: string | null = null;
  private killFeedTimer = 0;

  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;

  private readonly onResize: () => void;
  private readonly onFurnaceKey: (event: KeyboardEvent) => void;
  private readonly onTelemetry: (telemetry: CombatTelemetry) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onTelemetry: (telemetry: CombatTelemetry) => void,
    arenaId: ArenaId = "foundry_pit"
  ) {
    this.onTelemetry = onTelemetry;
    this.arenaId = arenaId;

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
    this.assetLoader = new AssetLoader(app);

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

    this.arena = new FoundryPitBuilder(app, this.arenaId, this.assetLoader);
    this.arena.setInstancingEnabled(isVisualFeatureEnabled(this.visualFeatures, 1));
    this.arena.setWorldPbrEnabled(isVisualFeatureEnabled(this.visualFeatures, 2));
    this.arena.setHeroLightingEnabled(isVisualFeatureEnabled(this.visualFeatures, 3));
    this.arena.setAoEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
    const initBloom = isVisualFeatureEnabled(this.visualFeatures, 6);
    this.arena.setBloomEmissiveEnabled(initBloom);
    this.arena.setVolumetricEnabled(isVisualFeatureEnabled(this.visualFeatures, 7));
    const initSpec = isVisualFeatureEnabled(this.visualFeatures, 8);
    this.arena.setSpecialtyShadersEnabled(initSpec);
    const initWeather = isVisualFeatureEnabled(this.visualFeatures, 9);
    this.dynamicEvents = new DynamicEventController(this.arenaId);
    this.chaseCamera = new ChaseCamera(app, getArenaConfig(this.arenaId).palette.skyHex);
    this.chaseCamera.setSpeedFeelEnabled(initWeather);
    this.cameraFrame = createHdrCameraFrame(app, this.chaseCamera.entity.camera);
    this.proximityLights = new ProximityLightPool(app, app.root, 12);
    this.proximityLights.setEnabled(initBloom);
    this.biomeWeather = new BiomeWeatherVolume(app, app.root, this.arenaId, 0.75, initWeather);
    this.tireSpray = new TireSprayPool(app, app.root, this.arenaId, 36);
    this.tireSpray.setEnabled(initWeather);
    this.planarReflection = this.chaseCamera.entity.camera
      ? new PlanarReflectionSystem(
          app,
          this.chaseCamera.entity.camera,
          this.arenaId,
          isVisualFeatureEnabled(this.visualFeatures, 5)
        )
      : null;
    this.planarReflection?.setCausticsEnabled(
      initSpec,
      getSpecialtyShaderConfig(this.arenaId).causticsStrength
    );
    this.unbindVisualHotkeys = bindVisualLevelHotkeys((next) => {
      this.visualFeatures = next;
      this.arena.setInstancingEnabled(isVisualFeatureEnabled(this.visualFeatures, 1));
      const pbrOn = isVisualFeatureEnabled(this.visualFeatures, 2);
      this.arena.setWorldPbrEnabled(pbrOn);
      const aoOn = isVisualFeatureEnabled(this.visualFeatures, 4);
      this.arena.setAoEnabled(aoOn);
      const bloomOn = isVisualFeatureEnabled(this.visualFeatures, 6);
      this.arena.setBloomEmissiveEnabled(bloomOn);
      this.vfx.setBloomEmissiveEnabled(bloomOn);
      this.proximityLights.setEnabled(bloomOn);
      const volOn = isVisualFeatureEnabled(this.visualFeatures, 7);
      this.arena.setVolumetricEnabled(volOn);
      const specOn = isVisualFeatureEnabled(this.visualFeatures, 8);
      this.arena.setSpecialtyShadersEnabled(specOn);
      const weatherOn =
        this.lastGraphicsPreset !== "low" && isVisualFeatureEnabled(this.visualFeatures, 9);
      this.biomeWeather.setEnabled(weatherOn);
      this.tireSpray.setEnabled(weatherOn);
      this.chaseCamera.setSpeedFeelEnabled(isVisualFeatureEnabled(this.visualFeatures, 9));
      const reflAllowed =
        this.lastGraphicsPreset === "high" || this.lastGraphicsPreset === "ultra";
      this.planarReflection?.setEnabled(
        reflAllowed && isVisualFeatureEnabled(this.visualFeatures, 5)
      );
      this.planarReflection?.setCausticsEnabled(
        specOn,
        getSpecialtyShaderConfig(this.arenaId).causticsStrength
      );
      this.playerRig.visual.setWorldPbrEnabled(pbrOn);
      this.playerRig.visual.setContactShadowEnabled(aoOn);
      this.playerRig.visual.setEmissiveBloomEnabled(bloomOn);
      this.playerRig.visual.setVolumetricBeamsEnabled(volOn);
      this.playerRig.visual.setFresnelRimEnabled(specOn, this.arenaId);
      for (const r of this.targetRigs) {
        r.visual.setWorldPbrEnabled(pbrOn);
        r.visual.setContactShadowEnabled(aoOn);
        r.visual.setEmissiveBloomEnabled(bloomOn);
        r.visual.setVolumetricBeamsEnabled(volOn);
        r.visual.setFresnelRimEnabled(specOn, this.arenaId);
      }
      const profile = this.arena.setHeroLightingEnabled(isVisualFeatureEnabled(this.visualFeatures, 3));
      applyRenderPipelinePreset(this.app, {
        preset: this.lastGraphicsPreset,
        exposure: profile.exposure,
        camera: this.chaseCamera.entity.camera,
        cameraFrame: this.cameraFrame,
        visualFeatures: this.visualFeatures,
        volumetricKind: this.arenaId,
        primaryLight: this.arena.primaryKeyLight
      });
      this.arena.setHeroLightingEnabled(isVisualFeatureEnabled(this.visualFeatures, 3));
    });
    this.skidMarks = new SkidMarkPool(app, 200);
    this.vehicleAudio = new VehicleAudio();
    this.combatAudio = new CombatAudio();
    this.vfx = new CombatVfxPool(app);
    this.vfx.setBloomEmissiveEnabled(initBloom);

    this.input = new InputManager({
      onSelectVehicle: (index) => {
        const nextId = VEHICLE_IDS[index];
        if (nextId) this.selectVehicle(nextId);
      },
      onReset: () => this.resetScene(),
      onToggleMute: () => {
        const muted = this.vehicleAudio.toggleMute();
        this.combatAudio.setMuted(muted);
      },
      onFireSpecial: () => this.triggerPlayerSpecial(),
      onUseAbility: () => this.triggerPlayerAbility()
    });

    const spawn = FOUNDRY_PIT_LAYOUT.spawnPoints[0];
    this.playerRig = this.createRig(
      "player",
      "PLAYER",
      "bruiser",
      spawn?.x ?? 0,
      spawn?.z ?? 52,
      spawn?.yaw ?? 0,
      true
    );
    // Equip a starter homing rocket so special weapons are testable right away
    this.playerRig.combat.specialWeapon = "homing_rocket";

    // Park 2 target hulls at visible mid-arena combat lanes
    this.targetRigs.push(
      this.createRig("target-viper", "VIPER BOT", "viper", -14, 24, Math.PI * 0.15, false),
      this.createRig("target-titan", "TITAN BOT", "titan", 16, 18, -Math.PI * 0.25, false)
    );

    this.chaseCamera.snapTo(this.playerRig.physics, this.playerRig.config);
    const arenaHdriId = getArenaHdriAssetId(this.arenaId);
    const atm = getArenaAtmosphereSettings(this.arenaId);
    void loadAndGenerateEnvAtlas(this.assetLoader, arenaHdriId).then((atlas) => {
      if (this.destroyed || !atlas) {
        atlas?.destroy();
        return;
      }
      this.envAtlasTex = atlas;
      setEnvironmentAtlas(this.app, atlas, this.arena.getActiveLightingProfile().envIntensity);
      const hdr = this.assetLoader.getTexture(arenaHdriId);
      if (hdr) {
        const sky = pc.EnvLighting.generateSkyboxCubemap(hdr, 256);
        this.skyboxTex = sky;
        this.app.scene.skybox = sky;
        this.app.scene.skyboxMip = atm.skyboxMip;
      }
    });

    app.on("update", this.onUpdate, this);
    app.start();
  }

  private createRig(
    id: string,
    label: string,
    vehicleId: VehicleId,
    x: number,
    z: number,
    yaw: number,
    isPlayer: boolean
  ): CombatEntityRig {
    const config = getVehicleConfig(vehicleId);
    const y = sampleFoundryElevation(x, z);
    const physics = createVehicleState(id, config, x, y, z, yaw);
    const combat = createCombatState(id, config.maxHp);
    const visual = new VehicleVisual(this.app, id, config, !isPlayer, this.assetLoader);
    visual.setWorldPbrEnabled(isVisualFeatureEnabled(this.visualFeatures, 2));
    visual.setContactShadowEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
    visual.setEmissiveBloomEnabled(isVisualFeatureEnabled(this.visualFeatures, 6));
    visual.setVolumetricBeamsEnabled(isVisualFeatureEnabled(this.visualFeatures, 7));
    visual.setFresnelRimEnabled(isVisualFeatureEnabled(this.visualFeatures, 8), this.arenaId);
    visual.sync(physics, false, 0);
    return {
      id,
      label,
      config,
      physics,
      combat,
      visual,
      isPlayer,
      respawnTimer: 0,
      spawnX: x,
      spawnZ: z,
      spawnYaw: yaw
    };
  }

  private getActors(): CombatActor[] {
    const list: CombatActor[] = [
      {
        id: this.playerRig.id,
        physics: this.playerRig.physics,
        combat: this.playerRig.combat,
        collisionRadius: this.playerRig.config.dimensions.collisionRadius
      }
    ];
    for (let i = 0; i < this.targetRigs.length; i++) {
      const r = this.targetRigs[i];
      if (!r) continue;
      list.push({
        id: r.id,
        physics: r.physics,
        combat: r.combat,
        collisionRadius: r.config.dimensions.collisionRadius
      });
    }
    return list;
  }

  selectVehicle(vehicleId: VehicleId): void {
    if (this.playerRig.config.id === vehicleId) return;
    const prev = this.playerRig;
    const config = getVehicleConfig(vehicleId);
    prev.visual.destroy();
    const physics = createVehicleState(
      "player",
      config,
      prev.physics.x,
      prev.physics.y,
      prev.physics.z,
      prev.physics.yaw
    );
    physics.boost = prev.physics.boost;
    const combat = createCombatState("player", config.maxHp);
    combat.specialWeapon = prev.combat.specialWeapon;
    const visual = new VehicleVisual(this.app, "player", config, false, this.assetLoader);
    visual.sync(physics, false, 0);
    this.playerRig = {
      ...prev,
      config,
      physics,
      combat,
      visual
    };
  }

  triggerFurnaceWarning(): void {
    this.furnace.triggerWarningNow();
  }

  triggerPlayerSpecial(): void {
    const actors = this.getActors();
    const playerActor = actors[0];
    if (!playerActor) return;
    const res = this.weapons.fireSpecial(playerActor, actors, this.simTime);
    if (!res.activated) return;

    if (res.weapon === "homing_rocket") {
      this.combatAudio.playRocketLaunch();
      this.chaseCamera.addConcussion(0.45, 3.2, 0.34);
    } else if (res.weapon === "proximity_mine") {
      this.combatAudio.playMineDrop();
      this.chaseCamera.addConcussion(0.28, 1.5, 0.16);
    } else if (res.weapon === "emp") {
      this.combatAudio.playEmp();
      this.chaseCamera.addConcussion(0.92, 6.2, 0.38);
    } else if (res.weapon === "nano_repair") {
      this.combatAudio.playRepair();
      this.playerRig.visual.triggerPowerUpAura("#2CEB7A", 1.35);
    }

    for (const exp of res.explosions) {
      this.vfx.spawnExplosion(exp);
      this.chaseCamera.addConcussion(exp.kind === "emp" ? 1.05 : 1.15, exp.kind === "emp" ? 6.5 : 5.5, 0.48);
    }
    for (const hit of res.hits) {
      this.handleCombatHit(hit.targetId, hit.attackerId, hit.damage, hit.eliminated);
    }
  }

  triggerPlayerAbility(): void {
    const activated = activateSignatureAbility(
      this.playerRig.config.signatureAbility,
      this.playerRig.physics,
      this.playerRig.combat,
      this.playerRig.config.boostSpeed
    );
    if (activated) {
      this.combatAudio.playAbility();
      this.chaseCamera.addShake(0.35);
    }
  }

  resetScene(): void {
    const sp = FOUNDRY_PIT_LAYOUT.spawnPoints[0];
    resetVehicleState(
      this.playerRig.physics,
      this.playerRig.config,
      sp?.x ?? 0,
      sp?.y ?? 0,
      sp?.z ?? 52,
      sp?.yaw ?? 0
    );
    resetCombatState(this.playerRig.combat, this.playerRig.config.maxHp, 0);
    this.playerRig.combat.specialWeapon = "homing_rocket";
    this.playerRig.respawnTimer = 0;

    for (const t of this.targetRigs) {
      resetVehicleState(t.physics, t.config, t.spawnX, 0, t.spawnZ, t.spawnYaw);
      resetCombatState(t.combat, t.config.maxHp, 0);
      t.respawnTimer = 0;
      t.visual.sync(t.physics, false, 0);
    }

    this.weapons.clear();
    this.pickups.reset();
    this.furnace.reset();
    this.dynamicEvents.reset();
    this.boostPads.clear();
    this.skidMarks.clear();
    this.cooldowns.clear();
    this.score = 0;
    this.kills = 0;
    this.killFeedText = null;
    this.killFeedTimer = 0;
    this.hitStopTimer = 0;
    this.chaseCamera.snapTo(this.playerRig.physics, this.playerRig.config);
  }

  toggleMute(): boolean {
    const muted = this.vehicleAudio.toggleMute();
    this.combatAudio.setMuted(muted);
    return muted;
  }

  applySettings(settings: ControlSettings): void {
    this.lastGraphicsPreset = settings.graphicsPreset;
    const profile = this.arena.setHeroLightingEnabled(isVisualFeatureEnabled(this.visualFeatures, 3));
    const cfg = applyRenderPipelinePreset(this.app, {
      preset: settings.graphicsPreset,
      exposure: profile.exposure,
      camera: this.chaseCamera.entity.camera,
      cameraFrame: this.cameraFrame,
      visualFeatures: this.visualFeatures,
      volumetricKind: this.arenaId,
      primaryLight: this.arena.primaryKeyLight
    });
    this.arena.setHeroLightingEnabled(isVisualFeatureEnabled(this.visualFeatures, 3));
    const weatherOn =
      settings.graphicsPreset !== "low" && isVisualFeatureEnabled(this.visualFeatures, 9);
    this.biomeWeather.setEnabled(weatherOn);
    this.tireSpray.setEnabled(weatherOn);
    this.chaseCamera.setSpeedFeelEnabled(isVisualFeatureEnabled(this.visualFeatures, 9));
    this.planarReflection?.setEnabled(
      (settings.graphicsPreset === "high" || settings.graphicsPreset === "ultra") &&
        isVisualFeatureEnabled(this.visualFeatures, 5)
    );
    setEnvironmentAtlas(this.app, cfg.useEnvAtlas ? this.envAtlasTex : null, profile.envIntensity);
    this.app.scene.skybox = cfg.useEnvAtlas ? this.skyboxTex : null;
    this.adaptiveQuality.setCeiling(this.app.graphicsDevice.maxPixelRatio);
    this.playerRig.visual.setGraphicsPreset(settings.graphicsPreset);
    for (const r of this.targetRigs) {
      r.visual.setGraphicsPreset(settings.graphicsPreset);
    }
    this.combatAudio.setMuted(settings.muted);
    if (this.vehicleAudio.isMuted !== settings.muted) {
      this.vehicleAudio.toggleMute();
    }
  }

  setExternalDriveInput(input: Parameters<InputManager["setExternalInput"]>[0]): void {
    this.input.setExternalInput(input);
  }

  setExternalPrimaryFiring(firing: boolean): void {
    this.input.setExternalPrimaryFiring(firing);
  }

  private handleCombatHit(
    targetId: string,
    attackerId: string | null,
    damage: number,
    eliminated: boolean
  ): void {
    if (attackerId === "player" && targetId !== "player" && damage > 0) {
      this.hitMarkerTimer = 0.16;
      this.combatAudio.playHitMarker();
    }
    if (targetId === "player" && damage > 0) {
      this.damageFlashTimer = 0.28;
      this.chaseCamera.addConcussion(Math.min(1.25, 0.25 + damage / 32), Math.min(5.0, damage / 10), 0.32);
    }
    if (damage > 0) {
      const hitRig = this.findRig(targetId);
      hitRig?.visual.triggerHitJolt(Math.min(1.4, 0.45 + damage / 28));
    }

    if (eliminated) {
      this.combatAudio.playExplosion(true);
      this.chaseCamera.addConcussion(1.75, 7.8, 0.72);
      this.hitStopTimer = 0.05; // Brief commercial hit-stop punch on kill

      const rig = this.findRig(targetId);
      if (rig) {
        rig.respawnTimer = MATCH_CONSTANTS.RESPAWN_DELAY_SECONDS;
        this.vfx.spawnExplosion({
          kind: "vehicle_wreck",
          x: rig.physics.x,
          y: rig.physics.y + 1,
          z: rig.physics.z,
          radius: 6.5,
          ownerId: attackerId
        });
      }

      if (attackerId === "player" && targetId !== "player") {
        this.kills++;
        this.score += MATCH_CONSTANTS.KILL_SCORE;
        this.combatAudio.playKillConfirm();
        this.killFeedText = `ELIMINATED ${rig?.label ?? targetId.toUpperCase()} +${MATCH_CONSTANTS.KILL_SCORE}`;
        this.killFeedTimer = 3.0;
      } else if (targetId === "player") {
        this.killFeedText = "VEHICLE DESTROYED — RESPAWNING";
        this.killFeedTimer = 3.0;
      }
    }
  }

  private findRig(id: string): CombatEntityRig | undefined {
    if (this.playerRig.id === id) return this.playerRig;
    return this.targetRigs.find((r) => r.id === id);
  }

  private recordImpact(closingSpeed: number): void {
    if (closingSpeed < 1.5) return;
    this.lastImpactSpeed = closingSpeed;
    this.impactFlashTimer = 0.28;
    this.chaseCamera.addShake(Math.min(1.0, closingSpeed / 24));
    this.vehicleAudio.playImpact(closingSpeed);
  }

  private stepVerticalKnockup(rig: CombatEntityRig, dt: number): void {
    const groundY = sampleFoundryElevation(rig.physics.x, rig.physics.z);
    if (rig.physics.y > groundY + 0.02 || rig.physics.vy > 0.05) {
      rig.physics.vy -= GRAVITY * dt;
      rig.physics.y += rig.physics.vy * dt;
      if (rig.physics.y <= groundY) {
        rig.physics.y = groundY;
        rig.physics.vy = 0;
      }
    }
  }

  private stepFixedPhysics(dt: number): void {
    this.simTime += dt;
    const allRigs = [this.playerRig, ...this.targetRigs];

    // Step combat timers & auto-respawn
    for (const rig of allRigs) {
      stepCombatTimers(rig.combat, dt, this.simTime);
      rig.physics.hp = rig.combat.hp;

      if (!rig.combat.alive) {
        rig.respawnTimer -= dt;
        if (rig.respawnTimer <= 0) {
          const enemies = allRigs
            .filter((o) => o.id !== rig.id && o.combat.alive)
            .map((o) => ({ x: o.physics.x, z: o.physics.z }));
          const sp = selectFarthestSafeSpawn(enemies);
          resetVehicleState(rig.physics, rig.config, sp.x, sp.y, sp.z, sp.yaw);
          resetCombatState(
            rig.combat,
            rig.config.maxHp,
            MATCH_CONSTANTS.SPAWN_INVULNERABILITY_SECONDS
          );
          if (rig.isPlayer) {
            rig.combat.specialWeapon = "homing_rocket";
            this.chaseCamera.snapTo(rig.physics, rig.config);
          }
        }
      }
    }

    // Player movement & primary firing
    const currentInput = this.input.sample();
    // Step dynamic patrolling blast-shield barriers (1:1 parity with authoritative server)
    const dynamicSnap = this.dynamicEvents.step(dt);

    if (this.playerRig.combat.alive) {
      const slowMult = this.playerRig.combat.slowFactor;
      const effectiveDt = dt * (slowMult < 1 ? slowMult : 1);
      stepVehicleSimulation(
        this.playerRig.physics,
        currentInput,
        this.playerRig.config,
        effectiveDt,
        this.scratch
      );
      this.stepVerticalKnockup(this.playerRig, dt);

      const hitEvt = resolveFoundryCollisions(
        this.playerRig.physics,
        this.playerRig.config.dimensions.collisionRadius,
        this.simTime,
        dt,
        this.arenaId
      );
      if (hitEvt) this.recordImpact(hitEvt.closingSpeed);
      if (
        resolveMovingObstacleCollisions(
          this.playerRig.physics,
          this.playerRig.config.dimensions.collisionRadius,
          dynamicSnap.movingObstacles
        )
      ) {
        this.recordImpact(Math.max(4, this.playerRig.physics.speed * 0.6));
      }

      if (this.input.isPrimaryFiring()) {
        const actors = this.getActors();
        const playerActor = actors[0];
        if (playerActor) {
          const bolt = this.weapons.fireAutocannon(playerActor);
          if (bolt) {
            this.combatAudio.playAutocannon();
            this.chaseCamera.addShake(0.032);
          }
        }
      }

      const pad = this.boostPads.tryActivate(
        this.playerRig.physics,
        this.playerRig.config.boostSpeed,
        this.simTime
      );
      if (pad) {
        this.boostPadFlashTimer = 0.45;
        this.chaseCamera.addShake(0.22);
      }

      const picked = this.pickups.tryCollect(this.playerRig.physics, this.playerRig.combat);
      if (picked) {
        const claimedWeapon = this.playerRig.combat.specialWeapon ?? picked.weaponId;
        this.combatAudio.playPickup();
        this.vfx.spawnPickupClaim(picked.x, picked.y, picked.z, claimedWeapon);
        this.playerRig.visual.triggerPowerUpAura(getWeaponVisualAccentHex(claimedWeapon), 1.75);
        this.chaseCamera.addConcussion(0.32, 2.8, 0.14);
      }
    }

    // Target vehicles & ramming combat
    for (const dummy of this.targetRigs) {
      if (dummy.combat.alive) {
        stepVehicleSimulation(dummy.physics, this.dummyInput, dummy.config, dt, this.scratch);
        this.stepVerticalKnockup(dummy, dt);

        if (this.playerRig.combat.alive) {
          const vHit = resolveVehicleCollision(
            this.playerRig.physics,
            this.playerRig.config,
            dummy.physics,
            dummy.config,
            this.simTime,
            this.cooldowns
          );
          if (vHit) {
            this.recordImpact(vHit.closingSpeed);
            const shockBonus = this.playerRig.combat.shockRamActive
              ? SHOCK_RAM_DAMAGE_MULTIPLIER
              : 1.0;
            const ramDmg =
              calculateRamDamage(vHit.closingSpeed, this.playerRig.config.ramMultiplier) *
              shockBonus;
            if (ramDmg > 0) {
              const dmgRes = applyDamage(dummy.combat, ramDmg, "ram", "player", this.simTime);
              dummy.physics.hp = dummy.combat.hp;
              this.handleCombatHit(dummy.id, "player", dmgRes.applied, dmgRes.eliminated);
            }
          }
        }

        resolveFoundryCollisions(
          dummy.physics,
          dummy.config.dimensions.collisionRadius,
          this.simTime,
          dt,
          this.arenaId
        );
        resolveMovingObstacleCollisions(
          dummy.physics,
          dummy.config.dimensions.collisionRadius,
          dynamicSnap.movingObstacles
        );
      }
    }

    // Step pickups & furnace hazard
    this.pickups.step(dt);
    this.furnace.update(dt);
    for (const rig of allRigs) {
      const hazardDmg = this.furnace.computeDamage(rig.physics, dt);
      if (hazardDmg > 0 && rig.combat.alive) {
        const res = applyDamage(rig.combat, hazardDmg, "furnace", null, this.simTime);
        rig.physics.hp = rig.combat.hp;
        this.handleCombatHit(rig.id, null, res.applied, res.eliminated);
      }
    }

    // Step projectiles & mines
    const weaponResult = this.weapons.step(dt, this.getActors(), this.simTime);
    for (const exp of weaponResult.explosions) {
      this.vfx.spawnExplosion(exp);
      this.combatAudio.playExplosion(exp.kind === "vehicle_wreck");
      // Distance-attenuated concussion shockwave vibration for rockets, landmines & EMP
      const dist = Math.hypot(
        exp.x - this.playerRig.physics.x,
        exp.z - this.playerRig.physics.z
      );
      const atten = Math.max(0.18, 1 - dist / 64);
      const baseStrength = exp.kind === "mine" ? 1.55 : exp.kind === "rocket" ? 1.25 : 0.85;
      this.chaseCamera.addConcussion(
        baseStrength * atten,
        (exp.kind === "mine" ? 6.8 : 5.4) * atten,
        (exp.kind === "mine" ? 0.65 : 0.45) * atten
      );
    }
    for (const hit of weaponResult.hits) {
      this.handleCombatHit(hit.targetId, hit.attackerId, hit.damage, hit.eliminated);
    }

    // Skid marks on drift / hard brake
    const isHardBraking = currentInput.brake > 0.2 && this.playerRig.physics.forwardSpeed > 10;
    if (this.playerRig.combat.alive && (this.playerRig.physics.isDrifting || isHardBraking)) {
      this.skidMarks.emitPair(
        this.playerRig.physics.x,
        this.playerRig.physics.z,
        this.playerRig.physics.yaw,
        this.playerRig.config.dimensions.trackWidth,
        this.playerRig.config.dimensions.wheelbase * 0.5,
        this.playerRig.config.dimensions.wheelWidth,
        dt,
        this.playerRig.physics.y
      );
      this.tireSpray.emitPair(
        this.playerRig.physics.x,
        this.playerRig.physics.y,
        this.playerRig.physics.z,
        this.playerRig.physics.yaw,
        this.playerRig.config.dimensions.trackWidth,
        this.playerRig.config.dimensions.wheelbase * 0.5,
        this.playerRig.physics.speed,
        dt
      );
    }
  }

  private onUpdate(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const nextDpr = this.adaptiveQuality.update(rawDt);
    if (nextDpr !== null) {
      this.app.graphicsDevice.maxPixelRatio = nextDpr;
      this.app.resizeCanvas();
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    this.simAccumulator += dt;
    let subSteps = 0;
    while (this.simAccumulator >= FIXED_SIM_DT && subSteps < 4) {
      this.stepFixedPhysics(FIXED_SIM_DT);
      this.simAccumulator -= FIXED_SIM_DT;
      subSteps++;
    }

    this.impactFlashTimer = Math.max(0, this.impactFlashTimer - dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    this.boostPadFlashTimer = Math.max(0, this.boostPadFlashTimer - dt);
    if (this.killFeedTimer > 0) {
      this.killFeedTimer = Math.max(0, this.killFeedTimer - dt);
      if (this.killFeedTimer === 0) this.killFeedText = null;
    }

    const currentInput = this.input.sample();
    const isBraking = currentInput.brake > 0.1 && this.playerRig.physics.forwardSpeed > 0.5;
    this.playerRig.visual.root.enabled = this.playerRig.combat.alive;
    this.playerRig.visual.setActivePowerColor(
      this.playerRig.combat.specialWeapon
        ? getWeaponVisualAccentHex(this.playerRig.combat.specialWeapon)
        : null
    );
    this.playerRig.visual.sync(this.playerRig.physics, isBraking, dt);

    for (const d of this.targetRigs) {
      d.visual.root.enabled = d.combat.alive;
      d.visual.sync(d.physics, false, dt);
    }

    this.vfx.sync(this.weapons.projectiles, this.weapons.mines, this.pickups.pickups, dt);

    this.chaseCamera.update(
      this.playerRig.physics,
      this.playerRig.config,
      dt,
      FOUNDRY_CAMERA_OBSTACLES,
      CAMERA_BOUNDS
    );

    const fStatus = this.furnace.getStatus();
    this.arena.update(
      fStatus,
      this.chaseCamera.entity.getPosition(),
      dt,
      this.dynamicEvents.getSnapshot()
    );
    this.dynamicLightRequests.length = 0;
    this.vfx.collectDynamicLights(this.dynamicLightRequests, this.weapons.mines);
    this.proximityLights.sync(this.dynamicLightRequests, this.chaseCamera.entity.getPosition());
    const dynNow = this.dynamicEvents.getSnapshot();
    const surgeActive =
      dynNow.eventType === "sandstorm_gust" || dynNow.eventType === "cryo_slick";
    this.biomeWeather.update(
      dt,
      this.chaseCamera.entity.getPosition(),
      this.playerRig.physics.vx,
      this.playerRig.physics.vz,
      surgeActive
    );
    this.tireSpray.update(dt, this.chaseCamera.entity.getPosition());
    this.planarReflection?.update(dt);
    this.vehicleAudio.update(this.playerRig.physics, this.playerRig.config);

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
      const ability = ABILITY_CONFIGS[this.playerRig.config.signatureAbility];
      const spWeapon = this.playerRig.combat.specialWeapon;
      this.onTelemetry({
        vehicleId: this.playerRig.config.id,
        displayName: this.playerRig.config.displayName,
        role: this.playerRig.config.role,
        speedMs: this.playerRig.physics.speed,
        arenaId: this.arenaId,
        speedKmh: Math.round(this.playerRig.physics.speed * 3.6),
        elevationM: this.playerRig.physics.y,
        boost: this.playerRig.physics.boost,
        hp: this.playerRig.combat.hp,
        maxHp: this.playerRig.combat.maxHp,
        alive: this.playerRig.combat.alive,
        score: this.score,
        kills: this.kills,
        specialWeapon: spWeapon,
        specialWeaponName: spWeapon ? WEAPON_CONFIGS[spWeapon].displayName : "EMPTY",
        abilityName: ability.displayName,
        abilityCooldown: this.playerRig.combat.abilityCooldown,
        abilityMaxCooldown: ability.cooldownSec,
        abilityActive: this.playerRig.combat.abilityActiveTimer > 0,
        slowed: this.playerRig.combat.slowTimer > 0,
        invulnerable: this.playerRig.combat.invulnTimer > 0,
        isDrifting: this.playerRig.physics.isDrifting,
        isBoosting: this.playerRig.physics.isBoosting,
        hitMarkerFlash: this.hitMarkerTimer > 0,
        damageFlash: this.damageFlashTimer > 0,
        impactFlash: this.impactFlashTimer > 0,
        lastImpactSpeed: this.lastImpactSpeed,
        boostPadFlash: this.boostPadFlashTimer > 0,
        killFeedText: this.killFeedText,
        furnacePhase: fStatus.phase,
        furnaceCountdown:
          fStatus.phase === "ACTIVE" ? fStatus.timeRemainingInPhase : fStatus.timeUntilActive,
        inFurnaceHazard:
          fStatus.phase === "ACTIVE" && this.furnace.isVehicleInsideHazard(this.playerRig.physics),
        targets: this.targetRigs.map((t) => ({
          id: t.id,
          label: t.label,
          hp: t.combat.hp,
          maxHp: t.combat.maxHp,
          alive: t.combat.alive,
          slowed: t.combat.slowTimer > 0
        })),
        muted: this.vehicleAudio.isMuted,
        fps: this.currentFps,
        rendererType: this.rendererType,
        arenaStats: this.arena.stats
      });
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.unbindVisualHotkeys();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onFurnaceKey);
    this.app.off("update", this.onUpdate, this);
    this.input.destroy();
    this.vehicleAudio.destroy();
    this.combatAudio.destroy();
    this.vfx.destroy();
    this.skidMarks.destroy();
    this.playerRig.visual.destroy();
    for (const d of this.targetRigs) {
      d.visual.destroy();
    }
    setEnvironmentAtlas(this.app, null, 1.0);
    this.app.scene.skybox = null;
    this.envAtlasTex?.destroy();
    this.skyboxTex?.destroy();
    this.envAtlasTex = null;
    this.skyboxTex = null;
    this.assetLoader.dispose();
    this.arena.destroy();
    this.biomeWeather.destroy();
    this.tireSpray.destroy();
    this.proximityLights.destroy();
    this.planarReflection?.destroy();
    destroyHdrCameraFrame(this.cameraFrame);
    this.chaseCamera.destroy();
    this.app.destroy();
  }
}
