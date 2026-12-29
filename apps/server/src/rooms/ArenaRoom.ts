import crypto from "node:crypto";
import { Room, type AuthContext, type Client } from "@colyseus/core";
import { SESSION_COOKIE_NAME, parseCookieHeader } from "../auth/sessionCrypto.js";
import type { MatchResultWriteInput } from "../persistence/types.js";
import {
  BoostPadTracker,
  COMPETITIVE_CONSTANTS,
  CollisionCooldownTracker,
  CoreControlTracker,
  DynamicEventController,
  FOUNDRY_PIT_LAYOUT,
  FurnaceStateMachine,
  MATCH_CONSTANTS,
  MatchLifecycleController,
  MatchReplayRecorder,
  MessageRateLimiter,
  NET_MESSAGES,
  NETWORK_CONSTANTS,
  PickupManager,
  SHOCK_RAM_DAMAGE_MULTIPLIER,
  WeaponSystem,
  activateSignatureAbility,
  applyDamage,
  assignBalancedTeam,
  buildMatchResults,
  calculateRamDamage,
  computeTeamScores,
  createCombatState,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  generateRoomCode,
  getArenaConfig,
  getArenaHazardConfig,
  getModeRuleset,
  getVehicleConfig,
  resetCombatState,
  resetVehicleState,
  resolveFoundryCollisions,
  resolveMovingObstacleCollisions,
  resolveVehicleCollision,
  sampleFoundryElevation,
  sanitizeLoadout,
  selectFarthestSafeSpawn,
  stepCombatTimers,
  stepVehicleSimulation,
  sanitizeChatText,
  sanitizeDisplayName,
  validateArenaId,
  validateClientInput,
  validateGameMode,
  validateVehicleId,
  type ArenaId,
  type ChatScope,
  type CombatActor,
  type ExplosionEvent,
  type GameMode,
  type MatchParticipantSummary,
  type MatchReplayData,
  type MatchResultsSummary,
  type NetChatMessage,
  type NetEliminationEvent,
  type NetExplosionEvent,
  type NetHitEvent,
  type TeamId,
  type VehicleCombatState,
  type VehicleDefinition,
  type VehicleInput,
  type VehicleLoadout,
  type VehicleSimState,
  type WeaponHitEvent
} from "@iron-drift/shared";
import {
  ArenaState,
  MineSchema,
  PickupSchema,
  PlayerSchema,
  ProjectileSchema
} from "../schemas/ArenaState.js";
import { sharedPresenceTracker } from "../presence/presenceTracker.js";
import { serverMetrics } from "../monitoring/metrics.js";

const GRAVITY = 24;
const MAX_INPUT_MSG_PER_SEC = 65;
const MAX_ACTION_MSG_PER_SEC = 20;
const RECONNECT_GRACE_SECONDS = 20;

export type MatchPersistenceHandler = (input: MatchResultWriteInput) => Promise<void>;
export type RoomSessionResolver = (
  rawToken: string | undefined
) => Promise<{ readonly id: string; readonly displayName: string } | null>;

interface VerifiedRoomAuth {
  readonly persistentPlayerId: string | null;
  readonly verifiedDisplayName: string | null;
}

let matchPersistenceHandler: MatchPersistenceHandler | null = null;
let roomSessionResolver: RoomSessionResolver | null = null;

export function setArenaMatchPersistenceHandler(handler: MatchPersistenceHandler | null): void {
  matchPersistenceHandler = handler;
}

export function setArenaSessionResolver(resolver: RoomSessionResolver | null): void {
  roomSessionResolver = resolver;
}

interface ServerPlayerRuntime {
  sessionId: string;
  persistentPlayerId: string | null;
  displayName: string;
  config: VehicleDefinition;
  loadout: VehicleLoadout;
  team: TeamId;
  physics: VehicleSimState;
  combat: VehicleCombatState;
  latestInput: VehicleInput;
  firePrimary: boolean;
  lastAckSeq: number;
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  damageDealt: number;
  ready: boolean;
  respawnTimer: number;
  connected: boolean;
}

export interface ActiveRoomSummary {
  readonly roomId: string;
  readonly mode: GameMode;
  readonly arenaId: ArenaId;
  readonly isPrivate: boolean;
  readonly isRanked: boolean;
  readonly roomCode: string;
  readonly phase: string;
  readonly playerCount: number;
  readonly maxPlayers: number;
  readonly spectatorCount: number;
  readonly locked: boolean;
}

const activeRooms = new Map<string, ActiveRoomSummary>();
const completedReplays: MatchReplayData[] = [];
const MAX_STORED_REPLAYS = 20;

export function getActiveRoomSummaries(): ActiveRoomSummary[] {
  return Array.from(activeRooms.values());
}

/**
 * Exact internal lookup for private room join codes (never exposed in public /api/rooms listings).
 */
export function findActiveRoomByCode(code: string): ActiveRoomSummary | null {
  const normalized = code.trim().toUpperCase();
  if (normalized.length < 4 || normalized.length > 8) return null;
  for (const room of activeRooms.values()) {
    if (room.roomCode && room.roomCode === normalized) {
      return room;
    }
  }
  return null;
}

export function getStoredReplaySummaries() {
  return completedReplays.map((r) => ({
    matchUuid: r.matchUuid,
    mode: r.mode,
    arenaId: r.arenaId,
    durationSec: r.durationSec,
    eventCount: r.events.length,
    keyframeCount: r.keyframes.length
  }));
}

export function getStoredReplayById(matchUuid: string): MatchReplayData | null {
  return completedReplays.find((r) => r.matchUuid === matchUuid) ?? null;
}

export interface ArenaJoinOptions {
  displayName?: unknown;
  vehicleId?: unknown;
  mode?: unknown;
  arenaId?: unknown;
  isPrivate?: unknown;
  isRanked?: unknown;
  spectator?: unknown;
  roomCode?: unknown;
  playerId?: unknown;
  targetPlayers?: unknown;
  loadout?: unknown;
}

/**
 * Authoritative 6-player Colyseus 0.16 combat room with Phase 5 Match Lifecycle
 * & Phase 10 Ranked / Spectator support:
 *  - WAITING -> COUNTDOWN (5s) -> ACTIVE (180s) -> OVERTIME (30s, no respawns) -> RESULTS -> DISPOSED
 *  - Free For All & 3v3 Team Deathmatch (balanced teams, friendly-fire protection)
 *  - Ranked mode (requires >= 2 players, updates Elo/MMR server-authoritatively)
 *  - Spectator mode (read-only state sync, zero combat slot consumed, all mutating inputs blocked)
 *  - Private room join codes + host start control
 *  - 30 Hz fixed simulation / 20 Hz state patch broadcast
 */
export class ArenaRoom extends Room<ArenaState> {
  // Reserve headroom for spectators while locking public matchmaker at 6 combatants
  override maxClients =
    MATCH_CONSTANTS.MAX_PLAYERS + COMPETITIVE_CONSTANTS.MAX_SPECTATORS_PER_ROOM;
  override patchRate = Math.round(1000 / NETWORK_CONSTANTS.STATE_SYNC_HZ);

  private mode: GameMode = "ffa";
  private arenaId: ArenaId = "foundry_pit";
  private isPrivate = false;
  private isRanked = false;
  private roomCode = "";
  private hostId = "";
  private targetPlayers: number = MATCH_CONSTANTS.MAX_PLAYERS;
  private nextChatId = 1;
  private lifecycle = new MatchLifecycleController("ffa");
  private dynamicEvents = new DynamicEventController("foundry_pit");
  private readonly coreControl = new CoreControlTracker();
  private readonly replay = new MatchReplayRecorder();

  private readonly playersRuntime = new Map<string, ServerPlayerRuntime>();
  private readonly spectators = new Set<string>();
  private readonly spectatorPlayerIds = new Map<string, string>();
  private readonly weapons = new WeaponSystem();
  private readonly pickups = new PickupManager();
  private readonly boostPads = new BoostPadTracker();
  private furnace = new FurnaceStateMachine();
  private readonly cooldowns = new CollisionCooldownTracker();
  private readonly rateLimiter = new MessageRateLimiter();
  private readonly scratch = createSimulationScratch();
  private readonly tempInput = createEmptyInput();

  private simTime = 0;
  private tickCount = 0;
  private playerCounter = 1;
  private lastDynamicEventType = "none";
  private dynamicElapsedSec = 0;
  private currentMatchUuid = crypto.randomUUID();
  private matchStartedAt = new Date();

  override onCreate(options?: ArenaJoinOptions): void {
    this.mode = validateGameMode(options?.mode);
    this.arenaId = validateArenaId(options?.arenaId);
    this.isRanked = Boolean(options?.isRanked) && !options?.isPrivate;
    this.isPrivate = Boolean(options?.isPrivate);
    if (this.isPrivate) {
      const provided = typeof options?.roomCode === "string" ? options.roomCode.trim().toUpperCase() : "";
      this.roomCode = provided.length >= 4 ? provided.slice(0, 8) : generateRoomCode(6);
      const rawTarget = Number(options?.targetPlayers);
      this.targetPlayers =
        Number.isInteger(rawTarget) && rawTarget >= 2 && rawTarget <= MATCH_CONSTANTS.MAX_PLAYERS
          ? rawTarget
          : MATCH_CONSTANTS.MAX_PLAYERS;
    } else {
      this.targetPlayers = MATCH_CONSTANTS.MAX_PLAYERS;
    }

    this.lifecycle = new MatchLifecycleController(this.mode);
    this.dynamicEvents = new DynamicEventController(this.arenaId);
    this.furnace = new FurnaceStateMachine(getArenaHazardConfig(this.arenaId));
    this.coreControl.reset();
    const arenaCfg = getArenaConfig(this.arenaId);

    const state = new ArenaState();
    state.phase = this.lifecycle.phase;
    state.mode = this.mode;
    state.arenaId = this.arenaId;
    state.arena = arenaCfg.name;
    state.isPrivate = this.isPrivate;
    state.isRanked = this.isRanked;
    state.targetPlayers = this.targetPlayers;
    state.spectatorCount = 0;
    state.roomCode = this.roomCode;
    this.setState(state);

    this.resetPickupsSchema();
    this.updateRoomRegistry();

    this.onMessage(NET_MESSAGES.INPUT, (client, raw) => {
      this.handleInputMessage(client, raw);
    });

    this.onMessage(NET_MESSAGES.ACTION, (client, raw) => {
      this.handleActionMessage(client, raw);
    });

    this.onMessage(NET_MESSAGES.SELECT_VEHICLE, (client, raw) => {
      this.handleSelectVehicle(client, raw);
    });

    this.onMessage(NET_MESSAGES.READY, (client, raw) => {
      this.handleReadyMessage(client, raw);
    });

    this.onMessage(NET_MESSAGES.START_MATCH, (client) => {
      this.handleStartMatch(client);
    });

    this.onMessage(NET_MESSAGES.REMATCH, (client) => {
      this.handleRematch(client);
    });

    this.onMessage(NET_MESSAGES.CHAT, (client, raw) => {
      this.handleChatMessage(client, raw);
    });

    this.onMessage(NET_MESSAGES.UPDATE_LOADOUT, (client, raw) => {
      this.handleUpdateLoadout(client, raw);
    });

    this.onMessage(NET_MESSAGES.PING, (client, raw) => {
      const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
      const clientTimeMs = typeof obj?.clientTimeMs === "number" && Number.isFinite(obj.clientTimeMs)
        ? obj.clientTimeMs
        : Date.now();
      client.send(NET_MESSAGES.PONG, { clientTimeMs, serverTimeMs: Date.now() });
    });

    // Authoritative 30 Hz fixed simulation loop (passes clamped wall dt for accurate match timers)
    this.setSimulationInterval((deltaTimeMs) => {
      const wallDt = Math.min(0.1, Math.max(0.005, deltaTimeMs / 1000));
      this.stepSimulation(NETWORK_CONSTANTS.SIMULATION_DT, wallDt);
    }, 1000 / NETWORK_CONSTANTS.SIMULATION_HZ);
  }

  /**
   * Resolves player identity strictly from the server-verified HttpOnly session cookie
   * so clients can never spoof another player's `playerId` via join options.
   */
  override async onAuth(
    _client: Client,
    _options: ArenaJoinOptions,
    context: AuthContext
  ): Promise<VerifiedRoomAuth> {
    if (!roomSessionResolver) {
      return { persistentPlayerId: null, verifiedDisplayName: null };
    }
    try {
      const cookies = parseCookieHeader(context.headers.cookie);
      const profile = await roomSessionResolver(cookies[SESSION_COOKIE_NAME]);
      if (!profile) {
        return { persistentPlayerId: null, verifiedDisplayName: null };
      }
      return {
        persistentPlayerId: profile.id,
        verifiedDisplayName: profile.displayName
      };
    } catch {
      return { persistentPlayerId: null, verifiedDisplayName: null };
    }
  }

  override onJoin(client: Client, options?: ArenaJoinOptions, auth?: VerifiedRoomAuth): void {
    const persistentPlayerId = auth?.persistentPlayerId ?? null;

    // 10.7 Spectator Mode: read-only observer, no vehicle spawned, no combat slot consumed
    if (options?.spectator === true) {
      if (this.spectators.size >= COMPETITIVE_CONSTANTS.MAX_SPECTATORS_PER_ROOM) {
        client.leave(4002, "Spectator limit reached");
        return;
      }
      this.spectators.add(client.sessionId);
      if (persistentPlayerId) {
        this.spectatorPlayerIds.set(client.sessionId, persistentPlayerId);
        sharedPresenceTracker.enterRoom(persistentPlayerId, "spectating");
      }
      this.state.spectatorCount = this.spectators.size;
      this.updateRoomRegistry();
      return;
    }

    // Hard cap on combat slots even if spectator headroom exists
    if (this.playersRuntime.size >= MATCH_CONSTANTS.MAX_PLAYERS) {
      client.leave(4003, "Match combat slots full");
      return;
    }

    const vehicleId = validateVehicleId(options?.vehicleId) ?? "bruiser";
    const config = getVehicleConfig(vehicleId);
    const fallbackName = `DRIVER-${this.playerCounter++}`;
    const displayName = auth?.verifiedDisplayName
      ? sanitizeDisplayName(auth.verifiedDisplayName, fallbackName)
      : sanitizeDisplayName(options?.displayName, fallbackName);

    if (!this.hostId || !this.playersRuntime.has(this.hostId)) {
      this.hostId = client.sessionId;
      this.state.hostId = this.hostId;
    }

    const existingTeams = Array.from(this.playersRuntime.values()).map((p) => p.team);
    const team = assignBalancedTeam(this.mode, existingTeams);

    const spawn = this.selectInitialSpawn(team, client.sessionId);
    const physics = createVehicleState(
      client.sessionId,
      config,
      spawn.x,
      spawn.y,
      spawn.z,
      spawn.yaw
    );
    const combat = createCombatState(client.sessionId, config.maxHp);
    combat.invulnTimer = MATCH_CONSTANTS.SPAWN_INVULNERABILITY_SECONDS;

    const rawLoadout =
      typeof options?.loadout === "object" && options.loadout !== null
        ? (options.loadout as Partial<VehicleLoadout>)
        : undefined;
    const loadout = sanitizeLoadout({ ...rawLoadout, vehicleId: config.id });

    const runtime: ServerPlayerRuntime = {
      sessionId: client.sessionId,
      persistentPlayerId,
      displayName,
      config,
      loadout,
      team,
      physics,
      combat,
      latestInput: createEmptyInput(),
      firePrimary: false,
      lastAckSeq: 0,
      score: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      damageDealt: 0,
      ready: false,
      respawnTimer: 0,
      connected: true
    };
    this.playersRuntime.set(client.sessionId, runtime);
    if (persistentPlayerId) {
      sharedPresenceTracker.enterRoom(persistentPlayerId, "in_match");
    }

    const schema = new PlayerSchema();
    schema.sessionId = client.sessionId;
    schema.displayName = displayName;
    schema.vehicleId = config.id;
    schema.team = team;
    this.syncPlayerSchema(runtime, schema);
    this.state.players.set(client.sessionId, schema);

    // Lock public matchmaker allocation once 6 combatants join so 7th opens a new room
    if (this.playersRuntime.size >= MATCH_CONSTANTS.MAX_PLAYERS) {
      void this.lock();
    }

    // Auto-start 10s countdown when target lobby size is reached (both public 6/6 and private targetPlayers)
    if (
      this.lifecycle.phase === "WAITING" &&
      this.playersRuntime.size >= this.targetPlayers
    ) {
      this.beginCountdown();
    }
    this.updateRoomRegistry();
  }

  override async onLeave(client: Client, consented: boolean): Promise<void> {
    if (this.spectators.has(client.sessionId)) {
      this.spectators.delete(client.sessionId);
      const specPid = this.spectatorPlayerIds.get(client.sessionId);
      if (specPid) {
        sharedPresenceTracker.leaveRoom(specPid);
        this.spectatorPlayerIds.delete(client.sessionId);
      }
      this.state.spectatorCount = this.spectators.size;
      this.updateRoomRegistry();
      return;
    }

    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime) return;

    runtime.connected = false;
    runtime.firePrimary = false;
    runtime.latestInput = createEmptyInput();
    const schema = this.state.players.get(client.sessionId);
    if (schema) schema.connected = false;

    try {
      if (consented) {
        throw new Error("consented_leave");
      }
      await this.allowReconnection(client, RECONNECT_GRACE_SECONDS);
      runtime.connected = true;
      if (schema) schema.connected = true;
    } catch {
      if (runtime.persistentPlayerId) {
        sharedPresenceTracker.leaveRoom(runtime.persistentPlayerId);
      }
      this.playersRuntime.delete(client.sessionId);
      this.state.players.delete(client.sessionId);
      this.rateLimiter.remove(client.sessionId);

      // Reopen matchmaker slot when combatant count drops below max
      if (this.playersRuntime.size < MATCH_CONSTANTS.MAX_PLAYERS && this.locked) {
        void this.unlock();
      }

      // Reassign host if host departed
      if (this.hostId === client.sessionId) {
        const nextHost = this.playersRuntime.keys().next().value ?? "";
        this.hostId = nextHost;
        this.state.hostId = nextHost;
      }

      // Abort countdown if lobby drops below safe minimum
      const minPlayers = this.isRanked
        ? COMPETITIVE_CONSTANTS.RANKED_MIN_PLAYERS
        : this.isPrivate
          ? 2
          : 1;
      if (this.lifecycle.phase === "COUNTDOWN" && this.playersRuntime.size < minPlayers) {
        this.lifecycle.transitionTo("WAITING");
      }
      this.updateRoomRegistry();
    }
  }

  override onDispose(): void {
    activeRooms.delete(this.roomId);
    for (const p of this.playersRuntime.values()) {
      if (p.persistentPlayerId) sharedPresenceTracker.leaveRoom(p.persistentPlayerId);
    }
    for (const pid of this.spectatorPlayerIds.values()) {
      sharedPresenceTracker.leaveRoom(pid);
    }
    this.spectators.clear();
    this.spectatorPlayerIds.clear();
    this.lifecycle.transitionTo("DISPOSED");
    this.playersRuntime.clear();
    this.weapons.clear();
    this.cooldowns.clear();
    this.boostPads.clear();
    this.rateLimiter.clear();
  }

  private updateRoomRegistry(): void {
    activeRooms.set(this.roomId, {
      roomId: this.roomId,
      mode: this.mode,
      arenaId: this.arenaId,
      isPrivate: this.isPrivate,
      isRanked: this.isRanked,
      roomCode: this.roomCode,
      phase: this.lifecycle.phase,
      playerCount: this.playersRuntime.size,
      maxPlayers: MATCH_CONSTANTS.MAX_PLAYERS,
      spectatorCount: this.spectators.size,
      locked: this.locked
    });
  }

  private resetPickupsSchema(): void {
    this.pickups.reset();
    this.state.pickups.clear();
    for (const p of this.pickups.pickups) {
      const schema = new PickupSchema();
      schema.id = p.id;
      schema.x = p.x;
      schema.y = p.y;
      schema.z = p.z;
      schema.slotType = p.slotType;
      schema.weaponId = p.weaponId;
      schema.available = p.available;
      this.state.pickups.set(p.id, schema);
    }
  }

  private selectInitialSpawn(team: TeamId, excludeId: string) {
    if (getModeRuleset(this.mode).teamBased) {
      const teamSpawns = FOUNDRY_PIT_LAYOUT.spawnPoints.filter((s) => s.teamHint === team);
      if (teamSpawns.length > 0) {
        const usedCount = Array.from(this.playersRuntime.values()).filter((p) => p.team === team).length;
        const pick = teamSpawns[usedCount % teamSpawns.length];
        if (pick) return pick;
      }
    }
    return selectFarthestSafeSpawn(this.getActiveEnemyPositions(excludeId));
  }

  private getActiveEnemyPositions(excludeId: string): Array<{ x: number; z: number }> {
    const self = this.playersRuntime.get(excludeId);
    const isTeamMode = getModeRuleset(this.mode).teamBased;
    const positions: Array<{ x: number; z: number }> = [];
    for (const p of this.playersRuntime.values()) {
      if (p.sessionId === excludeId || !p.combat.alive) continue;
      if (isTeamMode && self && p.team === self.team) continue;
      positions.push({ x: p.physics.x, z: p.physics.z });
    }
    return positions;
  }

  private areFriendly(idA: string | null, idB: string | null): boolean {
    if (!getModeRuleset(this.mode).teamBased || !idA || !idB || idA === idB) return false;
    const a = this.playersRuntime.get(idA);
    const b = this.playersRuntime.get(idB);
    if (!a || !b) return false;
    return a.team !== "none" && a.team === b.team;
  }

  private handleReadyMessage(client: Client, raw: unknown): void {
    if (this.spectators.has(client.sessionId)) return;
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime || this.lifecycle.phase !== "WAITING") return;

    const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
    runtime.ready = typeof obj?.ready === "boolean" ? obj.ready : !runtime.ready;

    // Auto-start countdown when all connected players (>= 2) are ready
    const activePlayers = Array.from(this.playersRuntime.values()).filter((p) => p.connected);
    if (activePlayers.length >= 2 && activePlayers.every((p) => p.ready)) {
      this.beginCountdown();
    }
  }

  private handleStartMatch(client: Client): void {
    if (this.spectators.has(client.sessionId)) return;
    if (this.lifecycle.phase !== "WAITING") return;
    if (client.sessionId !== this.hostId) return;
    const minPlayers = this.isRanked ? COMPETITIVE_CONSTANTS.RANKED_MIN_PLAYERS : 1;
    if (this.playersRuntime.size < minPlayers) return;
    this.beginCountdown();
  }

  private handleRematch(client: Client): void {
    if (this.spectators.has(client.sessionId)) return;
    if (this.lifecycle.phase !== "RESULTS") return;
    if (this.playersRuntime.size < 1) return;
    this.resetMatchToWaiting();
  }

  private handleChatMessage(client: Client, raw: unknown): void {
    if (!this.rateLimiter.allow(`${client.sessionId}:chat`, 2, Date.now())) {
      return;
    }
    const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
    const text = sanitizeChatText(obj?.text);
    if (!text) return;

    const isSpectator = this.spectators.has(client.sessionId);
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!isSpectator && !runtime) return;

    const isTeamMode = getModeRuleset(this.mode).teamBased;
    const scope: ChatScope =
      !isSpectator && isTeamMode && obj?.scope === "team" && runtime && runtime.team !== "none"
        ? "team"
        : "all";

    const msg: NetChatMessage = {
      id: this.nextChatId++,
      senderId: client.sessionId,
      senderName: isSpectator ? "SPECTATOR" : runtime?.displayName ?? "DRIVER",
      team: isSpectator ? "none" : runtime?.team ?? "none",
      scope,
      isSpectator,
      text,
      sentAtMs: Date.now()
    };

    if (scope === "team" && runtime) {
      for (const c of this.clients) {
        const other = this.playersRuntime.get(c.sessionId);
        if (other && other.team === runtime.team) {
          c.send(NET_MESSAGES.CHAT, msg);
        }
      }
    } else {
      this.broadcast(NET_MESSAGES.CHAT, msg);
    }
  }

  private beginCountdown(): void {
    if (!this.lifecycle.transitionTo("COUNTDOWN")) return;
    this.currentMatchUuid = crypto.randomUUID();
    this.matchStartedAt = new Date();
    this.dynamicEvents.reset();
    this.lastDynamicEventType = "none";
    this.dynamicElapsedSec = 0;
    this.coreControl.reset();
    this.replay.start(this.currentMatchUuid, this.mode, this.arenaId);
    this.prepareMatchEntities();
  }

  private resetMatchToWaiting(): void {
    if (!this.lifecycle.transitionTo("WAITING")) return;
    this.state.winnerId = "";
    this.state.winnerName = "";
    this.state.winnerTeam = "none";
    this.state.teamAlphaScore = 0;
    this.state.teamBravoScore = 0;
    this.prepareMatchEntities();
    for (const p of this.playersRuntime.values()) {
      p.ready = false;
    }
  }

  private prepareMatchEntities(): void {
    this.weapons.clear();
    this.cooldowns.clear();
    this.boostPads.clear();
    this.furnace.reset();
    this.resetPickupsSchema();

    const players = Array.from(this.playersRuntime.values());
    let idx = 0;
    for (const p of players) {
      const spawns = getModeRuleset(this.mode).teamBased
        ? FOUNDRY_PIT_LAYOUT.spawnPoints.filter((s) => s.teamHint === p.team)
        : FOUNDRY_PIT_LAYOUT.spawnPoints;
      const sp = spawns[idx % spawns.length] ?? FOUNDRY_PIT_LAYOUT.spawnPoints[0];
      idx++;
      resetVehicleState(p.physics, p.config, sp?.x ?? 0, sp?.y ?? 0, sp?.z ?? 52, sp?.yaw ?? 0);
      resetCombatState(
        p.combat,
        p.config.maxHp,
        MATCH_CONSTANTS.SPAWN_INVULNERABILITY_SECONDS
      );
      p.latestInput = createEmptyInput();
      p.firePrimary = false;
      p.score = 0;
      p.kills = 0;
      p.deaths = 0;
      p.assists = 0;
      p.damageDealt = 0;
      p.respawnTimer = 0;
    }
  }

  private handleInputMessage(client: Client, raw: unknown): void {
    if (this.spectators.has(client.sessionId)) return;
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime) return;

    if (!this.rateLimiter.allow(client.sessionId, MAX_INPUT_MSG_PER_SEC, Date.now())) {
      serverMetrics.logSuspiciousEvent("INPUT_RATE_LIMIT", client.sessionId, "exceeded 65/s");
      return;
    }

    const res = validateClientInput(raw, runtime.lastAckSeq, this.tempInput);
    if (!res.valid) {
      serverMetrics.logSuspiciousEvent("INVALID_INPUT", client.sessionId, "rejected payload or seq");
      return;
    }

    runtime.lastAckSeq = res.seq;
    runtime.latestInput.throttle = res.input.throttle;
    runtime.latestInput.brake = res.input.brake;
    runtime.latestInput.steer = res.input.steer;
    runtime.latestInput.drift = res.input.drift;
    runtime.latestInput.boost = res.input.boost;
    runtime.firePrimary = res.firePrimary;
  }

  private handleActionMessage(client: Client, raw: unknown): void {
    if (this.spectators.has(client.sessionId)) return;
    if (!this.lifecycle.combatEnabled) return;
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime || !runtime.combat.alive) return;

    if (!this.rateLimiter.allow(`${client.sessionId}:act`, MAX_ACTION_MSG_PER_SEC, Date.now())) {
      return;
    }

    const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
    const kind = obj?.kind;

    if (kind === "use_ability") {
      activateSignatureAbility(
        runtime.config.signatureAbility,
        runtime.physics,
        runtime.combat,
        runtime.config.boostSpeed
      );
      return;
    }

    if (kind === "fire_special") {
      const actors = this.buildActorList();
      const actor = actors.find((a) => a.id === client.sessionId);
      if (!actor) return;

      const res = this.weapons.fireSpecial(actor, actors, this.simTime);
      if (!res.activated) return;

      this.broadcastExplosions(res.explosions);
      this.processHits(res.hits);
    }
  }

  private handleSelectVehicle(client: Client, raw: unknown): void {
    if (this.spectators.has(client.sessionId)) return;
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime) return;

    const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
    const nextId = validateVehicleId(obj?.vehicleId);
    if (!nextId || nextId === runtime.config.id) return;

    const nextCfg = getVehicleConfig(nextId);
    runtime.config = nextCfg;
    runtime.loadout = { ...runtime.loadout, vehicleId: nextCfg.id };
    const { x, y, z, yaw, boost } = runtime.physics;
    runtime.physics = createVehicleState(client.sessionId, nextCfg, x, y, z, yaw);
    runtime.physics.boost = boost;
    runtime.combat.maxHp = nextCfg.maxHp;
    runtime.combat.hp = Math.min(runtime.combat.hp, nextCfg.maxHp);
    runtime.physics.hp = runtime.combat.hp;
  }

  private handleUpdateLoadout(client: Client, raw: unknown): void {
    if (this.spectators.has(client.sessionId)) return;
    if (!this.rateLimiter.allow(`${client.sessionId}:loadout`, 6, Date.now())) return;
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime || typeof raw !== "object" || raw === null) return;
    runtime.loadout = sanitizeLoadout({
      ...(raw as Partial<VehicleLoadout>),
      vehicleId: runtime.config.id
    });
  }

  private buildActorList(): CombatActor[] {
    const list: CombatActor[] = [];
    for (const p of this.playersRuntime.values()) {
      list.push({
        id: p.sessionId,
        physics: p.physics,
        combat: p.combat,
        collisionRadius: p.config.dimensions.collisionRadius
      });
    }
    return list;
  }

  private buildParticipants(): MatchParticipantSummary[] {
    const list: MatchParticipantSummary[] = [];
    for (const p of this.playersRuntime.values()) {
      list.push({
        sessionId: p.sessionId,
        displayName: p.displayName,
        vehicleId: p.config.id,
        team: p.team,
        score: p.score,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        damageDealt: Math.round(p.damageDealt),
        alive: p.combat.alive,
        hp: Math.round(p.combat.hp)
      });
    }
    return list;
  }

  private finalizeMatch(results: MatchResultsSummary): void {
    const builtReplay = this.replay.build(results.durationSeconds);
    completedReplays.unshift(builtReplay);
    if (completedReplays.length > MAX_STORED_REPLAYS) completedReplays.pop();

    this.state.winnerId = results.winnerId ?? "";
    this.state.winnerName = results.winnerName;
    this.state.winnerTeam = results.winnerTeam;
    this.broadcast(NET_MESSAGES.MATCH_RESULTS, results);

    if (matchPersistenceHandler) {
      const isTeamMode = getModeRuleset(results.mode).teamBased;
      const participants = results.standings
        .map((st, idx) => {
          const rt = this.playersRuntime.get(st.sessionId);
          if (!rt?.persistentPlayerId) return null;
          const won = isTeamMode
            ? st.team !== "none" && st.team === results.winnerTeam
            : st.sessionId === results.winnerId;
          return {
            playerId: rt.persistentPlayerId,
            vehicleId: st.vehicleId,
            team: st.team,
            score: st.score,
            kills: st.kills,
            deaths: st.deaths,
            assists: st.assists,
            damageDealt: st.damageDealt,
            placement: idx + 1,
            won
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

      if (participants.length > 0) {
        void matchPersistenceHandler({
          matchUuid: this.currentMatchUuid,
          mode: results.mode,
          arena: this.state.arena,
          winnerId: results.winnerId,
          winnerTeam: results.winnerTeam,
          teamAlphaScore: results.teamAlphaScore,
          teamBravoScore: results.teamBravoScore,
          endedInOvertime: results.endedInOvertime,
          durationSeconds: results.durationSeconds,
          startedAt: this.matchStartedAt,
          completedAt: new Date(),
          isRanked: this.isRanked,
          participants
        });
      }
    }
  }

  private stepSimulation(dt: number, clockDt = dt): void {
    const tickStart = performance.now();
    this.simTime += dt;
    this.tickCount++;

    const players = Array.from(this.playersRuntime.values());
    const lifecycleEvt = this.lifecycle.step(clockDt, this.buildParticipants());

    if (lifecycleEvt.transitioned && lifecycleEvt.to === "RESULTS" && lifecycleEvt.results) {
      this.finalizeMatch(lifecycleEvt.results);
    }

    if (lifecycleEvt.transitioned) {
      this.updateRoomRegistry();
    }

    const canMove = this.lifecycle.movementEnabled;
    const canFight = this.lifecycle.combatEnabled;
    const canRespawn = this.lifecycle.respawnsAllowed;
    const modeRules = getModeRuleset(this.mode);
    if (canMove) this.dynamicElapsedSec += dt;
    const dynamicSnap = canMove ? this.dynamicEvents.step(dt) : this.dynamicEvents.getSnapshot();
    if (canMove && dynamicSnap.eventType !== this.lastDynamicEventType) {
      this.lastDynamicEventType = dynamicSnap.eventType;
      if (dynamicSnap.eventType !== "none") {
        this.replay.recordEvent({
          timeSec: this.lifecycle.elapsedActiveSeconds,
          kind: "dynamic_event",
          actorId: null,
          targetId: null,
          label: dynamicSnap.label,
          x: 0,
          y: 0,
          z: 0
        });
      }
    }
    const useExpansionWeapons =
      this.arenaId !== "foundry_pit" ||
      this.mode === "chaos_rush" ||
      this.mode === "core_control" ||
      this.mode === "last_car_standing";

    if (canMove) {
      this.replay.sampleKeyframe(
        this.lifecycle.elapsedActiveSeconds,
        players.map((p) => ({
          id: p.sessionId,
          x: p.physics.x,
          y: p.physics.y,
          z: p.physics.z,
          yaw: p.physics.yaw,
          alive: p.combat.alive
        }))
      );
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p) continue;

        stepCombatTimers(p.combat, dt, this.simTime);
        p.physics.hp = p.combat.hp;

        if (!p.combat.alive) {
          if (canRespawn) {
            p.respawnTimer -= dt;
            if (p.respawnTimer <= 0) {
              const sp = selectFarthestSafeSpawn(this.getActiveEnemyPositions(p.sessionId));
              resetVehicleState(p.physics, p.config, sp.x, sp.y, sp.z, sp.yaw);
              resetCombatState(
                p.combat,
                p.config.maxHp,
                MATCH_CONSTANTS.SPAWN_INVULNERABILITY_SECONDS
              );
              p.respawnTimer = 0;
            }
          }
          continue;
        }

        const slowMult = p.combat.slowFactor < 1 ? p.combat.slowFactor : 1;
        stepVehicleSimulation(
          p.physics,
          p.latestInput,
          p.config,
          dt * slowMult,
          this.scratch,
          {
            gripMultiplier: dynamicSnap.gripMultiplier,
            speedMultiplier: dynamicSnap.speedMultiplier,
            boostRegenBonus: dynamicSnap.boostRegenBonus,
            boostRegenMultiplier: modeRules.boostRegenMultiplier
          }
        );

        const groundY = sampleFoundryElevation(p.physics.x, p.physics.z);
        if (p.physics.y > groundY + 0.02 || p.physics.vy > 0.05) {
          p.physics.vy -= GRAVITY * dt;
          p.physics.y += p.physics.vy * dt;
          if (p.physics.y <= groundY) {
            p.physics.y = groundY;
            p.physics.vy = 0;
          }
        }

        resolveFoundryCollisions(
        p.physics,
        p.config.dimensions.collisionRadius,
        this.simTime,
        dt,
        this.arenaId
      );
        resolveMovingObstacleCollisions(
          p.physics,
          p.config.dimensions.collisionRadius,
          dynamicSnap.movingObstacles
        );

        const pad = this.boostPads.tryActivate(p.physics, p.config.boostSpeed, this.simTime);
        if (pad) {
          this.broadcast(NET_MESSAGES.BOOST_PAD, { playerId: p.sessionId, padId: pad.id });
        }

        const picked = this.pickups.tryCollect(
          p.physics,
          p.combat,
          undefined,
          modeRules.pickupRespawnSec,
          useExpansionWeapons
        );
        if (picked) {
          this.replay.recordEvent({
            timeSec: this.lifecycle.elapsedActiveSeconds,
            kind: "pickup",
            actorId: p.sessionId,
            targetId: null,
            label: `${p.displayName} picked up ${p.combat.specialWeapon ?? "pickup"}`,
            x: picked.x,
            y: picked.y,
            z: picked.z
          });
          this.broadcast(NET_MESSAGES.PICKUP, {
            playerId: p.sessionId,
            pickupId: picked.id,
            weaponId: p.combat.specialWeapon
          });
        }

        if (canFight && p.firePrimary && p.connected) {
          this.weapons.fireAutocannon({
            id: p.sessionId,
            physics: p.physics,
            combat: p.combat,
            collisionRadius: p.config.dimensions.collisionRadius
          });
        }
      }

      // Vehicle collisions & authoritative ramming damage
      for (let i = 0; i < players.length; i++) {
        const a = players[i];
        if (!a || !a.combat.alive) continue;
        for (let j = i + 1; j < players.length; j++) {
          const b = players[j];
          if (!b || !b.combat.alive) continue;

          const evt = resolveVehicleCollision(
            a.physics,
            a.config,
            b.physics,
            b.config,
            this.simTime,
            this.cooldowns
          );
          if (!evt || !canFight || this.areFriendly(a.sessionId, b.sessionId)) continue;

          const dmgToB =
            calculateRamDamage(evt.closingSpeed, a.config.ramMultiplier) *
            (a.combat.shockRamActive ? SHOCK_RAM_DAMAGE_MULTIPLIER : 1);
          const dmgToA =
            calculateRamDamage(evt.closingSpeed, b.config.ramMultiplier) *
            (b.combat.shockRamActive ? SHOCK_RAM_DAMAGE_MULTIPLIER : 1);

          if (dmgToB > 0) {
            const r = applyDamage(b.combat, dmgToB, "ram", a.sessionId, this.simTime);
            b.physics.hp = b.combat.hp;
            if (r.applied > 0 || r.eliminated) {
              this.processSingleResult("ram", a.sessionId, b.sessionId, r.applied, r.eliminated, r.killerId, r.assistIds, b.physics.x, b.physics.y + 1, b.physics.z);
            }
          }
          if (dmgToA > 0) {
            const r = applyDamage(a.combat, dmgToA, "ram", b.sessionId, this.simTime);
            a.physics.hp = a.combat.hp;
            if (r.applied > 0 || r.eliminated) {
              this.processSingleResult("ram", b.sessionId, a.sessionId, r.applied, r.eliminated, r.killerId, r.assistIds, a.physics.x, a.physics.y + 1, a.physics.z);
            }
          }
        }
      }

      // Pickups & furnace hazard
      this.pickups.step(dt);
      this.furnace.update(dt);
      if (canFight) {
        for (const p of players) {
          if (!p.combat.alive) continue;
          const dmg = this.furnace.computeDamage(p.physics, dt);
          if (dmg > 0) {
            const r = applyDamage(p.combat, dmg, "furnace", null, this.simTime);
            p.physics.hp = p.combat.hp;
            if (r.applied > 0 || r.eliminated) {
              this.processSingleResult("furnace", null, p.sessionId, r.applied, r.eliminated, r.killerId, r.assistIds, p.physics.x, p.physics.y + 1, p.physics.z);
            }
          }
        }

        const weaponRes = this.weapons.step(dt, this.buildActorList(), this.simTime);
        this.broadcastExplosions(weaponRes.explosions);
        this.processHits(weaponRes.hits);

        // Dynamic arena hazard zones (Phase 11.5)
        for (const z of dynamicSnap.hazardZones) {
          const rSq = z.radius * z.radius;
          for (const p of players) {
            if (!p.combat.alive) continue;
            const dx = p.physics.x - z.x;
            const dz = p.physics.z - z.z;
            if (dx * dx + dz * dz <= rSq) {
              const r = applyDamage(p.combat, z.dps * dt, "furnace", null, this.simTime);
              p.physics.hp = p.combat.hp;
              if (r.applied > 0 || r.eliminated) {
                this.processSingleResult("furnace", null, p.sessionId, r.applied, r.eliminated, r.killerId, r.assistIds, p.physics.x, p.physics.y + 1, p.physics.z);
              }
            }
          }
        }

        // Core Control zone scoring (Phase 11.4)
        if (this.mode === "core_control") {
          const core = this.coreControl.step(
            dt,
            players.map((p) => ({
              x: p.physics.x,
              z: p.physics.z,
              alive: p.combat.alive,
              team: p.team
            }))
          );
          if (core.reachedLimit && this.lifecycle.transitionTo("RESULTS")) {
            const winTeam: TeamId = core.alphaScore >= core.bravoScore ? "alpha" : "bravo";
            const baseResults = buildMatchResults(
              this.mode,
              this.buildParticipants(),
              false,
              this.lifecycle.elapsedActiveSeconds
            );
            const results: MatchResultsSummary = {
              ...baseResults,
              winnerTeam: winTeam,
              winnerName: winTeam === "alpha" ? "TEAM ALPHA" : "TEAM BRAVO",
              teamAlphaScore: Math.max(baseResults.teamAlphaScore, core.alphaScore),
              teamBravoScore: Math.max(baseResults.teamBravoScore, core.bravoScore)
            };
            this.finalizeMatch(results);
            this.updateRoomRegistry();
          }
        }
      }
    }

    // Update authoritative state schema
    const teamScores = computeTeamScores(this.buildParticipants());
    const coreStatus = this.mode === "core_control" ? this.coreControl.getStatus() : null;
    const fStatus = this.furnace.getStatus();
    this.state.phase = this.lifecycle.phase;
    this.state.dynamicEventType = dynamicSnap.eventType;
    this.state.dynamicEventLabel = dynamicSnap.label;
    this.state.dynamicElapsedSec = this.dynamicElapsedSec;
    this.state.matchTimeRemaining = this.lifecycle.timeRemaining;
    this.state.teamAlphaScore = coreStatus ? coreStatus.alphaScore : teamScores.alpha;
    this.state.teamBravoScore = coreStatus ? coreStatus.bravoScore : teamScores.bravo;
    this.state.tick = this.tickCount;
    this.state.serverTimeMs = Date.now();
    this.state.furnacePhase = fStatus.phase;
    this.state.furnaceCountdown =
      fStatus.phase === "ACTIVE" ? fStatus.timeRemainingInPhase : fStatus.timeUntilActive;

    for (const p of players) {
      const schema = this.state.players.get(p.sessionId);
      if (schema) this.syncPlayerSchema(p, schema);
    }

    this.syncProjectilesSchema();
    this.syncMinesSchema();
    this.syncPickupsSchema();
    serverMetrics.recordTickDurationMs(performance.now() - tickStart);
  }

  private broadcastExplosions(explosions: readonly ExplosionEvent[]): void {
    for (const e of explosions) {
      const msg: NetExplosionEvent = {
        kind: e.kind,
        x: e.x,
        y: e.y,
        z: e.z,
        radius: e.radius,
        ownerId: e.ownerId
      };
      this.broadcast(NET_MESSAGES.EXPLOSION, msg);
    }
  }

  private processHits(hits: readonly WeaponHitEvent[]): void {
    for (const h of hits) {
      // Friendly fire protection in TDM
      if (this.areFriendly(h.attackerId, h.targetId)) continue;
      this.processSingleResult(
        h.kind,
        h.attackerId,
        h.targetId,
        h.damage,
        h.eliminated,
        h.killerId,
        h.assistIds,
        h.x,
        h.y,
        h.z
      );
    }
  }

  private processSingleResult(
    kind: NetHitEvent["kind"],
    attackerId: string | null,
    targetId: string,
    damage: number,
    eliminated: boolean,
    killerId: string | null,
    assistIds: readonly string[],
    x: number,
    y: number,
    z: number
  ): void {
    if (attackerId && attackerId !== targetId && damage > 0) {
      const attacker = this.playersRuntime.get(attackerId);
      if (attacker) attacker.damageDealt += damage;
    }

    const hitMsg: NetHitEvent = { kind, attackerId, targetId, damage, x, y, z };
    this.broadcast(NET_MESSAGES.HIT, hitMsg);

    if (!eliminated) return;

    const victim = this.playersRuntime.get(targetId);
    if (victim) {
      victim.deaths++;
      victim.respawnTimer = MATCH_CONSTANTS.RESPAWN_DELAY_SECONDS;
    }

    const scoreMult = getModeRuleset(this.mode).killScoreMultiplier;
    const killer = killerId ? this.playersRuntime.get(killerId) : undefined;
    if (killer && killer.sessionId !== targetId) {
      killer.kills++;
      killer.score += Math.round(MATCH_CONSTANTS.KILL_SCORE * scoreMult);
    }

    const assistNames: string[] = [];
    for (const aId of assistIds) {
      const helper = this.playersRuntime.get(aId);
      if (helper) {
        helper.assists++;
        helper.score += Math.round(MATCH_CONSTANTS.ASSIST_SCORE * scoreMult);
        assistNames.push(helper.displayName);
      }
    }

    this.replay.recordEvent({
      timeSec: this.lifecycle.elapsedActiveSeconds,
      kind: "elimination",
      actorId: killerId,
      targetId,
      label: `${killer?.displayName ?? "ARENA"} → ${victim?.displayName ?? targetId}`,
      x,
      y,
      z
    });

    const elimMsg: NetEliminationEvent = {
      victimId: targetId,
      victimName: victim?.displayName ?? targetId,
      killerId,
      killerName: killer?.displayName ?? null,
      assistIds,
      assistNames,
      source: kind
    };
    this.broadcast(NET_MESSAGES.ELIMINATION, elimMsg);
  }

  private syncPlayerSchema(p: ServerPlayerRuntime, s: PlayerSchema): void {
    s.vehicleId = p.config.id;
    const nextLoadoutJson = JSON.stringify(p.loadout);
    if (s.loadoutJson !== nextLoadoutJson) {
      s.loadoutJson = nextLoadoutJson;
    }
    s.team = p.team;
    s.x = p.physics.x;
    s.y = p.physics.y;
    s.z = p.physics.z;
    s.vx = p.physics.vx;
    s.vy = p.physics.vy;
    s.vz = p.physics.vz;
    s.yaw = p.physics.yaw;
    s.yawRate = p.physics.yawRate;
    s.speed = p.physics.speed;
    s.boost = p.physics.boost;
    s.hp = p.combat.hp;
    s.maxHp = p.combat.maxHp;
    s.alive = p.combat.alive;
    s.isDrifting = p.physics.isDrifting;
    s.isBoosting = p.physics.isBoosting;
    s.visualRearYawDeg = p.physics.visualRearYawDeg;
    s.visualBodyRollDeg = p.physics.visualBodyRollDeg;
    s.visualBodyPitchDeg = p.physics.visualBodyPitchDeg;
    s.visualWheelSteerDeg = p.physics.visualWheelSteerDeg;
    s.wheelSpinRad = p.physics.wheelSpinRad;
    s.specialWeapon = p.combat.specialWeapon ?? "";
    s.abilityCooldown = p.combat.abilityCooldown;
    s.abilityActive = p.combat.abilityActiveTimer > 0;
    s.slowed = p.combat.slowTimer > 0;
    s.invulnerable = p.combat.invulnTimer > 0;
    s.score = p.score;
    s.kills = p.kills;
    s.deaths = p.deaths;
    s.assists = p.assists;
    s.damageDealt = Math.round(p.damageDealt);
    s.ready = p.ready;
    s.lastAckSeq = p.lastAckSeq;
    s.connected = p.connected;
  }

  private syncProjectilesSchema(): void {
    const aliveIds = new Set<string>();
    for (const proj of this.weapons.projectiles) {
      aliveIds.add(proj.id);
      let s = this.state.projectiles.get(proj.id);
      if (!s) {
        s = new ProjectileSchema();
        s.id = proj.id;
        s.kind = proj.kind;
        s.ownerId = proj.ownerId;
        this.state.projectiles.set(proj.id, s);
      }
      s.x = proj.x;
      s.y = proj.y;
      s.z = proj.z;
      s.vx = proj.vx;
      s.vy = proj.vy;
      s.vz = proj.vz;
    }
    for (const id of this.state.projectiles.keys()) {
      if (!aliveIds.has(id)) this.state.projectiles.delete(id);
    }
  }

  private syncMinesSchema(): void {
    const aliveIds = new Set<string>();
    for (const mine of this.weapons.mines) {
      aliveIds.add(mine.id);
      let s = this.state.mines.get(mine.id);
      if (!s) {
        s = new MineSchema();
        s.id = mine.id;
        s.ownerId = mine.ownerId;
        this.state.mines.set(mine.id, s);
      }
      s.x = mine.x;
      s.y = mine.y;
      s.z = mine.z;
      s.armed = mine.armed;
    }
    for (const id of this.state.mines.keys()) {
      if (!aliveIds.has(id)) this.state.mines.delete(id);
    }
  }

  private syncPickupsSchema(): void {
    for (const p of this.pickups.pickups) {
      const s = this.state.pickups.get(p.id);
      if (!s) continue;
      s.weaponId = p.weaponId;
      s.available = p.available;
    }
  }
}
