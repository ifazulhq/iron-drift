import * as pc from "playcanvas";
import type { ControlSettings } from "@iron-drift/ui";
import {
  ABILITY_CONFIGS,
  DynamicEventController,
  FOUNDRY_CAMERA_OBSTACLES,
  FOUNDRY_PIT_LAYOUT,
  MATCH_CONSTANTS,
  NETWORK_CONSTANTS,
  VEHICLE_IDS,
  WEAPON_CONFIGS,
  createSimulationScratch,
  createVehicleState,
  getArenaConfig,
  getModeRuleset,
  getVehicleConfig,
  isWeaponIdString,
  pruneKillFeed,
  resolveFoundryCollisions,
  resolveMovingObstacleCollisions,
  sanitizeLoadout,
  stepVehicleSimulation,
  validateArenaId,
  validateGameMode,
  validateVehicleId,
  type ArenaBounds,
  type ArenaId,
  type ChatScope,
  type FurnacePhase,
  type GameMode,
  type KillFeedEntry,
  type MatchPhase,
  type MatchResultsSummary,
  type MineState,
  type NetChatMessage,
  type PickupState,
  type ProjectileState,
  type SpecialWeaponId,
  type VehicleDefinition,
  type VehicleId,
  type VehicleLoadout,
  type VehicleSimState,
  type WeaponId
} from "@iron-drift/shared";
import {
  FoundryPitBuilder,
  getArenaAtmosphereSettings,
  getArenaHdriAssetId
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
import type { MinimapSnapshot } from "../ui/MinimapRenderer";
import {
  NetworkClient,
  type ConnectionStatus,
  type NetArenaSnapshot,
  type NetPlayerSnapshot
} from "../network/NetworkClient";
import {
  SnapshotInterpolator,
  type InterpolatedTransform
} from "../network/SnapshotInterpolator";

export interface MultiplayerTelemetry {
  readonly arenaId: ArenaId;
  readonly connectionStatus: ConnectionStatus;
  readonly statusDetail?: string;
  readonly pingMs: number;
  readonly phase: MatchPhase;
  readonly mode: GameMode;
  readonly isPrivate: boolean;
  readonly isRanked: boolean;
  readonly isSpectator: boolean;
  readonly spectatorCount: number;
  readonly spectateTargetName: string;
  readonly roomCode: string;
  readonly isHost: boolean;
  readonly isReady: boolean;
  readonly matchTimeRemaining: number;
  readonly teamAlphaScore: number;
  readonly teamBravoScore: number;
  readonly playerCount: number;
  readonly maxPlayers: number;
  readonly targetPlayers: number;
  readonly roomId: string | null;
  readonly localSessionId: string | null;
  readonly vehicleId: VehicleId;
  readonly displayName: string;
  readonly speedMs: number;
  readonly speedKmh: number;
  readonly elevationM: number;
  readonly boost: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly alive: boolean;
  readonly score: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly specialWeaponName: string;
  readonly hasSpecialWeapon: boolean;
  readonly abilityName: string;
  readonly abilityCooldown: number;
  readonly slowed: boolean;
  readonly invulnerable: boolean;
  readonly isDrifting: boolean;
  readonly isBoosting: boolean;
  readonly hitMarkerFlash: boolean;
  readonly damageFlash: boolean;
  readonly killFeed: readonly KillFeedEntry[];
  readonly results: MatchResultsSummary | null;
  readonly furnacePhase: FurnacePhase;
  readonly furnaceCountdown: number;
  readonly dynamicEventLabel: string;
  readonly dynamicEventActive: boolean;
  readonly scoreboard: ReadonlyArray<{
    readonly sessionId: string;
    readonly displayName: string;
    readonly team: string;
    readonly ready: boolean;
    readonly score: number;
    readonly kills: number;
    readonly deaths: number;
    readonly isLocal: boolean;
    readonly connected: boolean;
  }>;
  readonly muted: boolean;
  readonly fps: number;
  readonly rendererType: string;
  readonly minimap: MinimapSnapshot;
}

const CAMERA_BOUNDS: ArenaBounds = {
  halfWidth: FOUNDRY_PIT_LAYOUT.apothem - 0.5,
  halfDepth: FOUNDRY_PIT_LAYOUT.apothem - 0.5
};

const FIXED_NET_DT = NETWORK_CONSTANTS.SIMULATION_DT;

interface RemoteVisualRig {
  vehicleId: VehicleId;
  visual: VehicleVisual;
  simState: VehicleSimState;
  alive: boolean;
  lastLoadoutJson: string;
}

export class MultiplayerArenaScene {
  private readonly app: pc.Application;
  private readonly assetLoader: AssetLoader;
  private readonly rendererType: string;
  private envAtlasTex: pc.Texture | null = null;
  private skyboxTex: pc.Texture | null = null;
  private destroyed = false;
  private readonly arena: FoundryPitBuilder;
  private readonly input: InputManager;
  private readonly chaseCamera: ChaseCamera;
  private readonly skidMarks: SkidMarkPool;
  private readonly vehicleAudio: VehicleAudio;
  private readonly combatAudio: CombatAudio;
  private readonly vfx: CombatVfxPool;
  private readonly interpolator = new SnapshotInterpolator();
  private readonly net: NetworkClient;
  private readonly scratch = createSimulationScratch();

  private localConfig: VehicleDefinition;
  private localPredicted: VehicleSimState;
  private localVisual: VehicleVisual;
  private localServerSnap: NetPlayerSnapshot | null = null;
  private readonly remoteRigs = new Map<string, RemoteVisualRig>();
  private readonly interpOut: InterpolatedTransform = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    visualRearYawDeg: 0,
    visualBodyRollDeg: 0,
    visualBodyPitchDeg: 0,
    visualWheelSteerDeg: 0,
    wheelSpinRad: 0
  };

  private latestProjectiles: ProjectileState[] = [];
  private latestMines: MineState[] = [];
  private latestPickups: PickupState[] = [];
  private latestPlayers: NetPlayerSnapshot[] = [];
  private phase: MatchPhase = "WAITING";
  private mode: GameMode = "ffa";
  private arenaId: ArenaId = "foundry_pit";
  private isPrivate = false;
  private isRanked = false;
  private isSpectator = false;
  private spectatorCount = 0;
  private spectateRoomId = "";
  private spectateTargetIndex = 0;
  private spectateTargetName = "";
  private roomCode = "";
  private hostId = "";
  private targetPlayers: number = MATCH_CONSTANTS.MAX_PLAYERS;
  private matchTimeRemaining = 0;
  private teamAlphaScore = 0;
  private teamBravoScore = 0;
  private furnacePhase: FurnacePhase = "IDLE";
  private furnaceCountdown = 35;
  private dynamicEvents = new DynamicEventController("foundry_pit");
  private readonly adaptiveQuality = new AdaptiveQualityScaler(
    typeof window !== "undefined" ? Math.min(2.0, Math.max(1.0, window.devicePixelRatio || 1)) : 1.0
  );
  private dynamicEventType = "none";
  private dynamicEventLabel = "STABLE";
  private killFeed: KillFeedEntry[] = [];
  private nextKillFeedId = 1;
  private results: MatchResultsSummary | null = null;

  private connectionStatus: ConnectionStatus = "CONNECTING";
  private statusDetail: string | undefined;
  private netSendAccum = 0;
  private hitMarkerTimer = 0;
  private damageFlashTimer = 0;
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;

  private readonly onResize: () => void;
  private readonly onSpectateKey: (e: KeyboardEvent) => void;
  private readonly cameraFrame: pc.CameraFrame | null;
  private readonly planarReflection: PlanarReflectionSystem | null;
  private readonly proximityLights: ProximityLightPool;
  private readonly biomeWeather: BiomeWeatherVolume;
  private readonly tireSpray: TireSprayPool;
  private readonly dynamicLightRequests: DynamicLightRequest[] = [];
  private visualFeatures: VisualFeatureState = getInitialVisualFeatures();
  private lastGraphicsPreset: ControlSettings["graphicsPreset"] = "high";
  private readonly unbindVisualHotkeys: () => void;
  private readonly onTelemetry: (telemetry: MultiplayerTelemetry) => void;
  private readonly onTogglePause?: () => void;
  private readonly onChatMessage?: (msg: NetChatMessage) => void;
  private readonly displayName: string;
  private readonly persistentPlayerId: string;
  private activeLoadout: VehicleLoadout | null = null;
  private showPlayerNames = true;
  private readonly nameplatesRoot: HTMLDivElement;
  private readonly nameplateEls = new Map<
    string,
    { el: HTMLDivElement; nameEl: HTMLSpanElement; hpFill: HTMLDivElement }
  >();
  private readonly projWorldVec = new pc.Vec3();
  private readonly projScreenVec = new pc.Vec3();

  constructor(
    canvas: HTMLCanvasElement,
    onTelemetry: (telemetry: MultiplayerTelemetry) => void,
    mode: GameMode = "ffa",
    initialVehicle: VehicleId = "bruiser",
    onTogglePause?: () => void,
    displayName?: string,
    persistentPlayerId?: string,
    initialLoadout?: VehicleLoadout,
    isPrivate = false,
    roomCode = "",
    isRanked = false,
    isSpectator = false,
    spectateRoomId = "",
    arenaId: ArenaId = "foundry_pit",
    targetPlayers: number = MATCH_CONSTANTS.MAX_PLAYERS,
    onChatMessage?: (msg: NetChatMessage) => void
  ) {
    this.onTelemetry = onTelemetry;
    this.onTogglePause = onTogglePause;
    this.onChatMessage = onChatMessage;
    this.mode = mode;
    this.arenaId = arenaId;
    this.isRanked = isRanked;
    this.isSpectator = isSpectator;
    this.spectateRoomId = spectateRoomId;
    this.targetPlayers = targetPlayers;
    this.displayName = displayName ?? `DRIVER-${Math.floor(100 + Math.random() * 899)}`;
    this.persistentPlayerId = persistentPlayerId ?? "";
    this.activeLoadout = initialLoadout ?? null;

    this.nameplatesRoot = document.createElement("div");
    this.nameplatesRoot.className = "player-nameplates";
    this.nameplatesRoot.id = "player-nameplates";
    this.nameplatesRoot.setAttribute("aria-hidden", "true");
    document.body.appendChild(this.nameplatesRoot);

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

    this.onSpectateKey = (e: KeyboardEvent) => {
      if (!this.isSpectator) return;
      if (e.code === "Tab" || e.code === "ArrowRight") {
        e.preventDefault();
        this.cycleSpectateTarget(1);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        this.cycleSpectateTarget(-1);
      }
    };
    window.addEventListener("keydown", this.onSpectateKey);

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
      this.localVisual.setWorldPbrEnabled(pbrOn);
      this.localVisual.setContactShadowEnabled(aoOn);
      this.localVisual.setEmissiveBloomEnabled(bloomOn);
      this.localVisual.setVolumetricBeamsEnabled(volOn);
      this.localVisual.setFresnelRimEnabled(specOn, this.arenaId);
      for (const rig of this.remoteRigs.values()) {
        rig.visual.setWorldPbrEnabled(pbrOn);
        rig.visual.setContactShadowEnabled(aoOn);
        rig.visual.setEmissiveBloomEnabled(bloomOn);
        rig.visual.setVolumetricBeamsEnabled(volOn);
        rig.visual.setFresnelRimEnabled(specOn, this.arenaId);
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

    this.localConfig = getVehicleConfig(initialVehicle);
    this.localPredicted = createVehicleState("local", this.localConfig, 0, 0, 52, 0);
    this.localVisual = new VehicleVisual(app, "local-player", this.localConfig, false, this.assetLoader);
    this.localVisual.setWorldPbrEnabled(isVisualFeatureEnabled(this.visualFeatures, 2));
    this.localVisual.setContactShadowEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
    this.localVisual.setEmissiveBloomEnabled(isVisualFeatureEnabled(this.visualFeatures, 6));
    this.localVisual.setVolumetricBeamsEnabled(isVisualFeatureEnabled(this.visualFeatures, 7));
    this.localVisual.setFresnelRimEnabled(isVisualFeatureEnabled(this.visualFeatures, 8), this.arenaId);
    if (this.activeLoadout) {
      this.localVisual.applyLoadout(this.activeLoadout);
    }
    this.chaseCamera.snapTo(this.localPredicted, this.localConfig);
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

    this.input = new InputManager({
      onSelectVehicle: (index) => {
        const nextId = VEHICLE_IDS[index];
        if (nextId) this.selectVehicle(nextId);
      },
      onToggleMute: () => this.toggleMute(),
      onFireSpecial: () => this.net.sendAction("fire_special"),
      onUseAbility: () => this.net.sendAction("use_ability"),
      onTogglePause: () => this.onTogglePause?.()
    });

    this.net = new NetworkClient({
      onStatusChange: (status, detail) => {
        this.connectionStatus = status;
        this.statusDetail = detail;
      },
      onStateSnapshot: (snap) => this.handleServerSnapshot(snap),
      onExplosion: (evt) => {
        this.vfx.spawnExplosion(evt);
        this.combatAudio.playExplosion(evt.kind === "vehicle_wreck");
        const dist = Math.hypot(evt.x - this.localPredicted.x, evt.z - this.localPredicted.z);
        const atten = Math.max(0.2, 1 - dist / 64);
        const base =
          evt.kind === "vehicle_wreck"
            ? 1.75
            : evt.kind === "mine"
              ? 1.55
              : evt.kind === "rocket"
                ? 1.25
                : evt.kind === "emp"
                  ? 1.1
                  : 0.95;
        this.chaseCamera.addConcussion(base * atten, 6.2 * atten, 0.52 * atten);
      },
      onHit: (evt) => {
        const myId = this.net.sessionId;
        if (evt.attackerId === myId && evt.targetId !== myId && evt.damage > 0) {
          this.hitMarkerTimer = 0.16;
          this.combatAudio.playHitMarker();
        }
        if (evt.targetId === myId && evt.damage > 0) {
          this.damageFlashTimer = 0.28;
          this.localVisual.triggerHitJolt(Math.min(1.4, 0.45 + evt.damage / 28));
          this.chaseCamera.addConcussion(Math.min(1.25, 0.25 + evt.damage / 30), Math.min(5.2, evt.damage / 10), 0.34);
        } else if (evt.damage > 0) {
          const remote = this.remoteRigs.get(evt.targetId);
          remote?.visual.triggerHitJolt(Math.min(1.4, 0.45 + evt.damage / 28));
        }
      },
      onElimination: (evt) => {
        if (evt.killerId === this.net.sessionId) {
          this.combatAudio.playKillConfirm();
        }
        this.killFeed = pruneKillFeed(
          [
            ...this.killFeed,
            {
              id: this.nextKillFeedId++,
              killerName: evt.killerName,
              victimName: evt.victimName,
              assistNames: evt.assistNames ?? [],
              source: evt.source,
              createdAtMs: Date.now()
            }
          ],
          Date.now()
        );
      },
      onMatchResults: (res) => {
        this.results = res;
      },
      onBoostPad: (evt) => {
        if (evt.playerId === this.net.sessionId) {
          this.chaseCamera.addShake(0.25);
        }
      },
      onPickup: (evt) => {
        const loc = FOUNDRY_PIT_LAYOUT.pickupLocations.find((p) => p.id === evt.pickupId);
        if (loc) {
          this.vfx.spawnPickupClaim(loc.x, loc.y, loc.z, evt.weaponId);
        }
        const accent = getWeaponVisualAccentHex(evt.weaponId);
        if (evt.playerId === this.net.sessionId) {
          this.combatAudio.playPickup();
          this.localVisual.triggerPowerUpAura(accent, 1.75);
          this.chaseCamera.addConcussion(0.32, 2.8, 0.14);
        } else {
          this.remoteRigs.get(evt.playerId)?.visual.triggerPowerUpAura(accent, 1.45);
        }
      },
      onChat: (msg) => {
        this.onChatMessage?.(msg);
      }
    });

    void this.joinQueue(mode, isPrivate, roomCode, isRanked, isSpectator, spectateRoomId);

    app.on("update", this.onUpdate, this);
    app.start();
  }

  joinQueue(
    mode: GameMode,
    isPrivate = false,
    roomCode = "",
    isRanked = false,
    isSpectator = false,
    roomId = ""
  ): void {
    this.mode = mode;
    this.isRanked = isRanked;
    this.isSpectator = isSpectator;
    this.spectateRoomId = roomId;
    this.results = null;
    this.killFeed = [];
    void this.net.connect({
      displayName: this.displayName,
      vehicleId: this.localConfig.id,
      mode,
      arenaId: this.arenaId,
      isPrivate,
      isRanked,
      spectator: isSpectator,
      roomId: roomId || undefined,
      roomCode,
      playerId: this.persistentPlayerId,
      targetPlayers: isPrivate ? this.targetPlayers : undefined,
      loadout: this.activeLoadout ?? undefined
    });
  }

  applyLoadout(loadout: VehicleLoadout): void {
    this.activeLoadout = loadout;
    this.localVisual.applyLoadout({ ...loadout, vehicleId: this.localConfig.id });
    this.net.sendUpdateLoadout({ ...loadout, vehicleId: this.localConfig.id });
  }

  cycleSpectateTarget(delta = 1): void {
    const aliveIds = this.latestPlayers.filter((p) => p.alive).map((p) => p.sessionId);
    if (aliveIds.length === 0) return;
    this.spectateTargetIndex =
      (this.spectateTargetIndex + delta + aliveIds.length) % aliveIds.length;
  }

  toggleReady(): void {
    const nextReady = !(this.localServerSnap?.ready ?? false);
    this.net.sendReady(nextReady);
  }

  startMatchAsHost(): void {
    this.net.sendStartMatch();
  }

  requestRematch(): void {
    this.results = null;
    this.net.sendRematch();
  }

  reconnect(): void {
    this.joinQueue(
      this.mode,
      this.isPrivate,
      this.roomCode,
      this.isRanked,
      this.isSpectator,
      this.spectateRoomId
    );
  }

  selectVehicle(vehicleId: VehicleId): void {
    if (this.localConfig.id === vehicleId) return;
    this.localConfig = getVehicleConfig(vehicleId);
    this.localVisual.destroy();
    this.localVisual = new VehicleVisual(this.app, "local-player", this.localConfig, false, this.assetLoader);
    if (this.activeLoadout) {
      this.localVisual.applyLoadout({ ...this.activeLoadout, vehicleId });
    }
    this.localPredicted.vehicleId = vehicleId;
    this.localPredicted.maxHp = this.localConfig.maxHp;
    this.net.sendSelectVehicle(vehicleId);
  }

  toggleMute(): boolean {
    const muted = this.vehicleAudio.toggleMute();
    this.combatAudio.setMuted(muted);
    return muted;
  }

  applySettings(settings: ControlSettings): void {
    this.lastGraphicsPreset = settings.graphicsPreset;
    this.showPlayerNames = settings.showPlayerNames;
    this.nameplatesRoot.classList.toggle("hidden", !settings.showPlayerNames);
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
    this.localVisual.setGraphicsPreset(settings.graphicsPreset);
    for (const rig of this.remoteRigs.values()) {
      rig.visual.setGraphicsPreset(settings.graphicsPreset);
    }
    const sfxVol = settings.masterVolume * settings.sfxVolume;
    this.combatAudio.setMuted(settings.muted);
    this.combatAudio.setVolume(sfxVol);
    this.vehicleAudio.setVolume(sfxVol);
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

  triggerSpecial(): void {
    this.net.sendAction("fire_special");
  }

  triggerAbility(): void {
    this.net.sendAction("use_ability");
  }

  sendChat(text: string, scope: ChatScope = "all"): void {
    this.net.sendChat(text, scope);
  }

  setTextInputLocked(locked: boolean): void {
    this.input.setTextInputLocked(locked);
  }

  private updateNameplates(): void {
    if (!this.showPlayerNames) return;
    const cam = this.chaseCamera.entity.camera;
    if (!cam) return;

    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const myId = this.net.sessionId;
    const seen = new Set<string>();

    for (const p of this.latestPlayers) {
      if (p.sessionId === myId || !p.alive) continue;
      const rig = this.remoteRigs.get(p.sessionId);
      if (!rig) continue;

      // Preserve stealth gameplay: hide nameplate while Phantom Cloak Shift is active
      const cfg = getVehicleConfig(rig.vehicleId);
      if (p.abilityActive && cfg.signatureAbility === "cloak_shift") continue;

      this.projWorldVec.set(
        rig.simState.x,
        rig.simState.y + cfg.dimensions.height + 0.95,
        rig.simState.z
      );
      cam.worldToScreen(this.projWorldVec, this.projScreenVec);
      const dist = this.projScreenVec.z;
      if (dist <= 0.5 || dist > 120) continue;

      const sx = this.projScreenVec.x;
      const sy = this.projScreenVec.y;
      if (sx < -120 || sx > viewW + 120 || sy < -60 || sy > viewH + 60) continue;

      seen.add(p.sessionId);
      let entry = this.nameplateEls.get(p.sessionId);
      if (!entry) {
        const el = document.createElement("div");
        el.className = "player-nameplate";
        const nameEl = document.createElement("span");
        nameEl.className = "np-name";
        const bar = document.createElement("div");
        bar.className = "np-hp-track";
        const hpFill = document.createElement("div");
        hpFill.className = "np-hp-fill";
        bar.appendChild(hpFill);
        el.appendChild(nameEl);
        el.appendChild(bar);
        this.nameplatesRoot.appendChild(el);
        entry = { el, nameEl, hpFill };
        this.nameplateEls.set(p.sessionId, entry);
      }

      if (entry.nameEl.textContent !== p.displayName) {
        entry.nameEl.textContent = p.displayName;
      }
      entry.el.classList.toggle("team-alpha", p.team === "alpha");
      entry.el.classList.toggle("team-bravo", p.team === "bravo");
      const hpPct = p.maxHp > 0 ? Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) : 0;
      entry.hpFill.style.width = `${hpPct}%`;
      entry.hpFill.classList.toggle("crit", hpPct <= 30);

      const scale = Math.max(0.72, Math.min(1.0, 1.0 - (dist - 14) / 145));
      const alpha = Math.max(0.42, Math.min(1.0, 1.0 - (dist - 38) / 96));
      entry.el.style.opacity = alpha.toFixed(2);
      entry.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
    }

    for (const [id, entry] of this.nameplateEls.entries()) {
      if (!seen.has(id)) {
        entry.el.remove();
        this.nameplateEls.delete(id);
      }
    }
  }

  private handleServerSnapshot(snap: NetArenaSnapshot): void {
    const nextPhase: MatchPhase =
      snap.phase === "COUNTDOWN" ||
      snap.phase === "ACTIVE" ||
      snap.phase === "OVERTIME" ||
      snap.phase === "RESULTS" ||
      snap.phase === "DISPOSED"
        ? snap.phase
        : "WAITING";

    if (nextPhase === "WAITING" && this.phase === "RESULTS") {
      this.results = null;
      this.killFeed = [];
    }

    this.phase = nextPhase;
    this.mode = validateGameMode(snap.mode);
    const nextArenaId = validateArenaId(snap.arenaId);
    if (nextArenaId !== this.arenaId) {
      this.arenaId = nextArenaId;
    }
    this.dynamicEventType = snap.dynamicEventType || "none";
    this.dynamicEventLabel = snap.dynamicEventLabel || "STABLE";
    this.dynamicEvents.reset();
    if (snap.dynamicElapsedSec > 0) {
      this.dynamicEvents.step(snap.dynamicElapsedSec);
    }
    this.isPrivate = snap.isPrivate;
    this.isRanked = snap.isRanked;
    this.spectatorCount = snap.spectatorCount;
    this.roomCode = snap.roomCode;
    this.hostId = snap.hostId;
    this.targetPlayers = snap.targetPlayers || MATCH_CONSTANTS.MAX_PLAYERS;
    this.matchTimeRemaining = snap.matchTimeRemaining;
    this.teamAlphaScore = snap.teamAlphaScore;
    this.teamBravoScore = snap.teamBravoScore;
    this.latestPlayers = snap.players;
    this.furnacePhase =
      snap.furnacePhase === "ACTIVE" || snap.furnacePhase === "WARNING"
        ? snap.furnacePhase
        : "IDLE";
    this.furnaceCountdown = snap.furnaceCountdown;

    const myId = this.net.sessionId;
    const seenRemotes = new Set<string>();

    for (const p of snap.players) {
      if (p.sessionId === myId) {
        this.localServerSnap = p;
        this.reconcileLocalPlayer(p);
      } else {
        seenRemotes.add(p.sessionId);
        this.ensureRemoteRig(p);
        this.interpolator.push(p.sessionId, {
          timeMs: snap.serverTimeMs,
          x: p.x,
          y: p.y,
          z: p.z,
          vx: p.vx,
          vy: p.vy,
          vz: p.vz,
          yaw: p.yaw,
          visualRearYawDeg: p.visualRearYawDeg,
          visualBodyRollDeg: p.visualBodyRollDeg,
          visualBodyPitchDeg: p.visualBodyPitchDeg,
          visualWheelSteerDeg: p.visualWheelSteerDeg,
          wheelSpinRad: p.wheelSpinRad
        });
      }
    }

    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!seenRemotes.has(id)) {
        rig.visual.destroy();
        this.remoteRigs.delete(id);
        this.interpolator.remove(id);
      }
    }

    this.latestProjectiles = snap.projectiles.map((p) => ({
      id: p.id,
      kind: p.kind === "homing_rocket" ? "homing_rocket" : "autocannon",
      ownerId: p.ownerId,
      x: p.x,
      y: p.y,
      z: p.z,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      damage: 0,
      hitRadius: 1,
      splashRadius: 0,
      age: 0,
      maxLifetime: 5,
      targetId: null,
      active: true
    }));

    this.latestMines = snap.mines.map((m) => ({
      id: m.id,
      ownerId: m.ownerId,
      x: m.x,
      y: m.y,
      z: m.z,
      age: 0,
      armTime: 1,
      triggerRadius: 4.5,
      damage: 55,
      knockUpImpulse: 9.5,
      maxLifetime: 25,
      armed: m.armed,
      active: true
    }));

    this.latestPickups = snap.pickups.map((pk) => {
      const validWeapon: SpecialWeaponId =
        isWeaponIdString(pk.weaponId) && pk.weaponId !== "autocannon"
          ? pk.weaponId
          : "homing_rocket";
      return {
        id: pk.id,
        x: pk.x,
        y: pk.y,
        z: pk.z,
        slotType: pk.slotType === "utility" ? "utility" : "weapon",
        weaponId: validWeapon,
        available: pk.available,
        respawnTimer: 0
      };
    });
  }

  private reconcileLocalPlayer(server: NetPlayerSnapshot): void {
    this.net.acknowledgeInputs(server.lastAckSeq);

    const prevX = this.localPredicted.x;
    const prevZ = this.localPredicted.z;

    this.localPredicted.x = server.x;
    this.localPredicted.y = server.y;
    this.localPredicted.z = server.z;
    this.localPredicted.vx = server.vx;
    this.localPredicted.vy = server.vy;
    this.localPredicted.vz = server.vz;
    this.localPredicted.yaw = server.yaw;
    this.localPredicted.yawRate = server.yawRate;
    this.localPredicted.speed = server.speed;
    this.localPredicted.boost = server.boost;
    this.localPredicted.hp = server.hp;
    this.localPredicted.maxHp = server.maxHp;
    this.localPredicted.isDrifting = server.isDrifting;
    this.localPredicted.isBoosting = server.isBoosting;
    this.localPredicted.wheelSpinRad = server.wheelSpinRad;

    const canMove = this.phase === "ACTIVE" || this.phase === "OVERTIME";
    if (!canMove) return;

    const pending = this.net.unacknowledgedInputs;
    const slowMult = server.slowed ? 0.6 : 1;
    const dynamicSnap = this.dynamicEvents.getSnapshot();
    const env = {
      gripMultiplier: dynamicSnap.gripMultiplier,
      speedMultiplier: dynamicSnap.speedMultiplier,
      boostRegenBonus: dynamicSnap.boostRegenBonus,
      boostRegenMultiplier: getModeRuleset(this.mode).boostRegenMultiplier
    };
    for (let i = 0; i < pending.length; i++) {
      const rec = pending[i];
      if (!rec) continue;
      stepVehicleSimulation(
        this.localPredicted,
        rec.input,
        this.localConfig,
        rec.dt * slowMult,
        this.scratch,
        env
      );
      resolveFoundryCollisions(
        this.localPredicted,
        this.localConfig.dimensions.collisionRadius,
        0,
        rec.dt,
        this.arenaId
      );
      resolveMovingObstacleCollisions(
        this.localPredicted,
        this.localConfig.dimensions.collisionRadius,
        dynamicSnap.movingObstacles
      );
    }

    const err = Math.hypot(this.localPredicted.x - prevX, this.localPredicted.z - prevZ);
    if (err > 0.05 && err < 3.5 && server.alive) {
      this.localPredicted.x = prevX + (this.localPredicted.x - prevX) * 0.45;
      this.localPredicted.z = prevZ + (this.localPredicted.z - prevZ) * 0.45;
    }
  }

  private applyRemoteLoadout(rig: RemoteVisualRig, rawJson: string | undefined): void {
    if (!rawJson || rawJson === rig.lastLoadoutJson) return;
    rig.lastLoadoutJson = rawJson;
    try {
      const parsed = JSON.parse(rawJson) as Partial<VehicleLoadout>;
      rig.visual.applyLoadout(sanitizeLoadout({ ...parsed, vehicleId: rig.vehicleId }));
    } catch {
      // ignore malformed loadout string
    }
  }

  private ensureRemoteRig(p: NetPlayerSnapshot): void {
    const vId: VehicleId = validateVehicleId(p.vehicleId) ?? "bruiser";
    const existing = this.remoteRigs.get(p.sessionId);
    if (existing && existing.vehicleId === vId) {
      existing.alive = p.alive;
      this.applyRemoteLoadout(existing, p.loadoutJson);
      return;
    }
    if (existing) existing.visual.destroy();
    const cfg = getVehicleConfig(vId);
    const visual = new VehicleVisual(this.app, `remote-${p.sessionId}`, cfg, false, this.assetLoader);
    visual.setWorldPbrEnabled(isVisualFeatureEnabled(this.visualFeatures, 2));
    visual.setContactShadowEnabled(isVisualFeatureEnabled(this.visualFeatures, 4));
    visual.setEmissiveBloomEnabled(isVisualFeatureEnabled(this.visualFeatures, 6));
    visual.setVolumetricBeamsEnabled(isVisualFeatureEnabled(this.visualFeatures, 7));
    visual.setFresnelRimEnabled(isVisualFeatureEnabled(this.visualFeatures, 8), this.arenaId);
    const simState = createVehicleState(p.sessionId, cfg, p.x, p.y, p.z, p.yaw);
    const rig: RemoteVisualRig = {
      vehicleId: vId,
      visual,
      simState,
      alive: p.alive,
      lastLoadoutJson: ""
    };
    this.applyRemoteLoadout(rig, p.loadoutJson);
    this.remoteRigs.set(p.sessionId, rig);
  }

  private onUpdate(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const nextDpr = this.adaptiveQuality.update(rawDt);
    if (nextDpr !== null) {
      this.app.graphicsDevice.maxPixelRatio = nextDpr;
      this.app.resizeCanvas();
    }
    const currentInput = this.input.sample();
    const firingPrimary = this.input.isPrimaryFiring();
    const canMove = this.phase === "ACTIVE" || this.phase === "OVERTIME";

    const dynamicSnap = canMove ? this.dynamicEvents.step(dt) : this.dynamicEvents.getSnapshot();
    const env = {
      gripMultiplier: dynamicSnap.gripMultiplier,
      speedMultiplier: dynamicSnap.speedMultiplier,
      boostRegenBonus: dynamicSnap.boostRegenBonus,
      boostRegenMultiplier: getModeRuleset(this.mode).boostRegenMultiplier
    };

    this.netSendAccum += dt;
    while (this.netSendAccum >= FIXED_NET_DT) {
      this.netSendAccum -= FIXED_NET_DT;
      const alive = this.localServerSnap?.alive ?? true;
      if (!this.isSpectator && this.connectionStatus === "CONNECTED" && canMove && alive) {
        this.net.sendInput(currentInput, firingPrimary, FIXED_NET_DT);
        const slowMult = this.localServerSnap?.slowed ? 0.6 : 1;
        stepVehicleSimulation(
          this.localPredicted,
          currentInput,
          this.localConfig,
          FIXED_NET_DT * slowMult,
          this.scratch,
          env
        );
        resolveFoundryCollisions(
          this.localPredicted,
          this.localConfig.dimensions.collisionRadius,
          0,
          FIXED_NET_DT,
          this.arenaId
        );
        resolveMovingObstacleCollisions(
          this.localPredicted,
          this.localConfig.dimensions.collisionRadius,
          dynamicSnap.movingObstacles
        );
      }
    }

    const localAlive = !this.isSpectator && (this.localServerSnap?.alive ?? true);
    this.localVisual.root.enabled = localAlive;
    if (localAlive) {
      this.localVisual.setActivePowerColor(
        this.localServerSnap?.specialWeapon
          ? getWeaponVisualAccentHex(this.localServerSnap.specialWeapon)
          : null
      );
      this.localVisual.sync(
        this.localPredicted,
        canMove && currentInput.brake > 0.1 && this.localPredicted.forwardSpeed > 0.5,
        dt
      );
    }

    if (canMove && localAlive && this.localPredicted.isDrifting) {
      this.skidMarks.emitPair(
        this.localPredicted.x,
        this.localPredicted.z,
        this.localPredicted.yaw,
        this.localConfig.dimensions.trackWidth,
        this.localConfig.dimensions.wheelbase * 0.5,
        this.localConfig.dimensions.wheelWidth,
        dt,
        this.localPredicted.y
      );
      this.tireSpray.emitPair(
        this.localPredicted.x,
        this.localPredicted.y,
        this.localPredicted.z,
        this.localPredicted.yaw,
        this.localConfig.dimensions.trackWidth,
        this.localConfig.dimensions.wheelbase * 0.5,
        this.localPredicted.speed,
        dt
      );
    }

    const nowMs = Date.now();
    this.killFeed = pruneKillFeed(this.killFeed, nowMs);

    for (const [id, rig] of this.remoteRigs.entries()) {
      rig.visual.root.enabled = rig.alive;
      if (!rig.alive) continue;
      if (this.interpolator.sample(id, nowMs, this.interpOut)) {
        rig.simState.x = this.interpOut.x;
        rig.simState.y = this.interpOut.y;
        rig.simState.z = this.interpOut.z;
        rig.simState.yaw = this.interpOut.yaw;
        rig.simState.visualRearYawDeg = this.interpOut.visualRearYawDeg;
        rig.simState.visualBodyRollDeg = this.interpOut.visualBodyRollDeg;
        rig.simState.visualBodyPitchDeg = this.interpOut.visualBodyPitchDeg;
        rig.simState.visualWheelSteerDeg = this.interpOut.visualWheelSteerDeg;
        rig.simState.wheelSpinRad = this.interpOut.wheelSpinRad;
        rig.visual.sync(rig.simState, false, dt);
      }
    }

    this.vfx.sync(this.latestProjectiles, this.latestMines, this.latestPickups, dt);

    let camTargetState = this.localPredicted;
    let camTargetConfig = this.localConfig;
    if (this.isSpectator) {
      const alivePlayers = this.latestPlayers.filter((p) => p.alive);
      if (alivePlayers.length > 0) {
        const picked = alivePlayers[this.spectateTargetIndex % alivePlayers.length];
        if (picked) {
          this.spectateTargetName = picked.displayName;
          const rig = this.remoteRigs.get(picked.sessionId);
          if (rig) {
            camTargetState = rig.simState;
            camTargetConfig = getVehicleConfig(rig.vehicleId);
          }
        }
      } else {
        this.spectateTargetName = "ARENA";
      }
    }

    this.chaseCamera.update(
      camTargetState,
      camTargetConfig,
      dt,
      FOUNDRY_CAMERA_OBSTACLES,
      CAMERA_BOUNDS
    );
    this.updateNameplates();

    this.arena.update(
      {
        phase: this.furnacePhase,
        cycleTime: 0,
        timeUntilActive: this.furnacePhase === "ACTIVE" ? 0 : this.furnaceCountdown,
        timeRemainingInPhase: this.furnaceCountdown,
        intensity: this.furnacePhase === "ACTIVE" ? 1 : this.furnacePhase === "WARNING" ? 0.7 : 0
      },
      this.chaseCamera.entity.getPosition(),
      dt,
      dynamicSnap,
      this.mode === "core_control"
    );
    this.dynamicLightRequests.length = 0;
    this.vfx.collectDynamicLights(this.dynamicLightRequests, this.latestMines);
    this.proximityLights.sync(this.dynamicLightRequests, this.chaseCamera.entity.getPosition());
    const surgeActive =
      this.dynamicEventType === "sandstorm_gust" || this.dynamicEventType === "cryo_slick";
    this.biomeWeather.update(
      dt,
      this.chaseCamera.entity.getPosition(),
      this.localPredicted.vx,
      this.localPredicted.vz,
      surgeActive
    );
    this.tireSpray.update(dt, this.chaseCamera.entity.getPosition());
    this.planarReflection?.update(dt);

    this.vehicleAudio.update(this.localPredicted, this.localConfig);

    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);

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
      const ability = ABILITY_CONFIGS[this.localConfig.signatureAbility];
      const spRaw = this.localServerSnap?.specialWeapon ?? "";
      const spKey: WeaponId | null = isWeaponIdString(spRaw) && spRaw !== "autocannon" ? spRaw : null;

      this.onTelemetry({
        connectionStatus: this.connectionStatus,
        statusDetail: this.statusDetail,
        pingMs: this.net.currentPingMs,
        phase: this.phase,
        mode: this.mode,
        isPrivate: this.isPrivate,
        isRanked: this.isRanked,
        isSpectator: this.isSpectator,
        spectatorCount: this.spectatorCount,
        spectateTargetName: this.spectateTargetName,
        roomCode: this.roomCode,
        isHost: Boolean(this.net.sessionId && this.hostId === this.net.sessionId),
        isReady: this.localServerSnap?.ready ?? false,
        matchTimeRemaining: this.matchTimeRemaining,
        teamAlphaScore: this.teamAlphaScore,
        teamBravoScore: this.teamBravoScore,
        playerCount: this.latestPlayers.length,
        maxPlayers: MATCH_CONSTANTS.MAX_PLAYERS,
        targetPlayers: this.targetPlayers,
        roomId: this.net.roomId,
        localSessionId: this.net.sessionId,
        vehicleId: this.localConfig.id,
        displayName: this.displayName,
        arenaId: this.arenaId,
        speedMs: this.localPredicted.speed,
        speedKmh: Math.round(this.localPredicted.speed * 3.6),
        elevationM: this.localPredicted.y,
        boost: this.localServerSnap?.boost ?? this.localPredicted.boost,
        hp: this.localServerSnap?.hp ?? this.localConfig.maxHp,
        maxHp: this.localServerSnap?.maxHp ?? this.localConfig.maxHp,
        alive: localAlive,
        score: this.localServerSnap?.score ?? 0,
        kills: this.localServerSnap?.kills ?? 0,
        deaths: this.localServerSnap?.deaths ?? 0,
        assists: this.localServerSnap?.assists ?? 0,
        specialWeaponName: spKey ? WEAPON_CONFIGS[spKey].displayName : "EMPTY",
        hasSpecialWeapon: Boolean(spKey),
        abilityName: ability.displayName,
        abilityCooldown: this.localServerSnap?.abilityCooldown ?? 0,
        slowed: this.localServerSnap?.slowed ?? false,
        invulnerable: this.localServerSnap?.invulnerable ?? false,
        isDrifting: this.localPredicted.isDrifting,
        isBoosting: this.localPredicted.isBoosting,
        hitMarkerFlash: this.hitMarkerTimer > 0,
        damageFlash: this.damageFlashTimer > 0,
        killFeed: this.killFeed,
        results: this.results,
        furnacePhase: this.furnacePhase,
        furnaceCountdown: this.furnaceCountdown,
        dynamicEventLabel: this.dynamicEventLabel,
        dynamicEventActive: this.dynamicEventType !== "none",
        scoreboard: [...this.latestPlayers]
          .sort((a, b) => b.score - a.score)
          .map((p) => ({
            sessionId: p.sessionId,
            displayName: p.displayName,
            team: p.team,
            ready: p.ready,
            score: p.score,
            kills: p.kills,
            deaths: p.deaths,
            isLocal: p.sessionId === this.net.sessionId,
            connected: p.connected
          })),
        muted: this.vehicleAudio.isMuted,
        fps: this.currentFps,
        rendererType: this.rendererType,
        minimap: {
          arenaId: this.arenaId,
          furnacePhase: this.furnacePhase,
          vehicles: this.latestPlayers.map((p) => {
            const isLocal = p.sessionId === this.net.sessionId;
            const cfg = getVehicleConfig(validateVehicleId(p.vehicleId) ?? "bruiser");
            const rig = this.remoteRigs.get(p.sessionId);
            return {
              x: isLocal ? this.localPredicted.x : rig ? rig.simState.x : p.x,
              z: isLocal ? this.localPredicted.z : rig ? rig.simState.z : p.z,
              yaw: isLocal ? this.localPredicted.yaw : rig ? rig.simState.yaw : p.yaw,
              team: p.team,
              isLocal,
              alive: p.alive,
              hidden: !isLocal && p.abilityActive && cfg.signatureAbility === "cloak_shift"
            };
          }),
          pickups: this.latestPickups.map((pk) => ({
            x: pk.x,
            z: pk.z,
            available: pk.available
          }))
        }
      });
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.unbindVisualHotkeys();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onSpectateKey);
    this.app.off("update", this.onUpdate, this);
    this.net.destroy();
    this.input.destroy();
    this.vehicleAudio.destroy();
    this.combatAudio.destroy();
    this.vfx.destroy();
    this.skidMarks.destroy();
    this.localVisual.destroy();
    for (const rig of this.remoteRigs.values()) rig.visual.destroy();
    this.remoteRigs.clear();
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
    this.nameplateEls.clear();
    this.nameplatesRoot.remove();
    this.app.destroy();
  }
}
