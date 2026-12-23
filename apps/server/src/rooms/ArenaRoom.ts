import crypto from "node:crypto";
import { Room, type Client } from "@colyseus/core";
import type { MatchResultWriteInput } from "../persistence/types.js";
import {
  BoostPadTracker,
  CollisionCooldownTracker,
  FOUNDRY_PIT_LAYOUT,
  FurnaceStateMachine,
  MATCH_CONSTANTS,
  MatchLifecycleController,
  MessageRateLimiter,
  NET_MESSAGES,
  NETWORK_CONSTANTS,
  PickupManager,
  SHOCK_RAM_DAMAGE_MULTIPLIER,
  WeaponSystem,
  activateSignatureAbility,
  applyDamage,
  assignBalancedTeam,
  calculateRamDamage,
  computeTeamScores,
  createCombatState,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  generateRoomCode,
  getVehicleConfig,
  resetCombatState,
  resetVehicleState,
  resolveFoundryCollisions,
  resolveVehicleCollision,
  sampleFoundryElevation,
  selectFarthestSafeSpawn,
  stepCombatTimers,
  stepVehicleSimulation,
  sanitizeDisplayName,
  validateClientInput,
  validateGameMode,
  validateVehicleId,
  type CombatActor,
  type ExplosionEvent,
  type GameMode,
  type MatchParticipantSummary,
  type NetEliminationEvent,
  type NetExplosionEvent,
  type NetHitEvent,
  type TeamId,
  type VehicleCombatState,
  type VehicleDefinition,
  type VehicleInput,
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

const GRAVITY = 24;
const MAX_INPUT_MSG_PER_SEC = 65;
const MAX_ACTION_MSG_PER_SEC = 20;
const RECONNECT_GRACE_SECONDS = 20;

export type MatchPersistenceHandler = (input: MatchResultWriteInput) => Promise<void>;

let matchPersistenceHandler: MatchPersistenceHandler | null = null;

export function setArenaMatchPersistenceHandler(handler: MatchPersistenceHandler | null): void {
  matchPersistenceHandler = handler;
}

interface ServerPlayerRuntime {
  sessionId: string;
  persistentPlayerId: string | null;
  displayName: string;
  config: VehicleDefinition;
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

export interface ArenaJoinOptions {
  displayName?: unknown;
  vehicleId?: unknown;
  mode?: unknown;
  isPrivate?: unknown;
  roomCode?: unknown;
  playerId?: unknown;
}

/**
 * Authoritative 6-player Colyseus 0.16 combat room with complete Phase 5 Match Lifecycle:
 *  - WAITING -> COUNTDOWN (5s) -> ACTIVE (180s) -> OVERTIME (30s, no respawns) -> RESULTS -> DISPOSED
 *  - Free For All & 3v3 Team Deathmatch (balanced teams, friendly-fire protection)
 *  - Private room join codes + host start control
 *  - 30 Hz fixed simulation / 20 Hz state patch broadcast
 */
export class ArenaRoom extends Room<ArenaState> {
  override maxClients = MATCH_CONSTANTS.MAX_PLAYERS;
  override patchRate = Math.round(1000 / NETWORK_CONSTANTS.STATE_SYNC_HZ);

  private mode: GameMode = "ffa";
  private isPrivate = false;
  private roomCode = "";
  private hostId = "";
  private lifecycle = new MatchLifecycleController("ffa");

  private readonly playersRuntime = new Map<string, ServerPlayerRuntime>();
  private readonly weapons = new WeaponSystem();
  private readonly pickups = new PickupManager();
  private readonly boostPads = new BoostPadTracker();
  private readonly furnace = new FurnaceStateMachine();
  private readonly cooldowns = new CollisionCooldownTracker();
  private readonly rateLimiter = new MessageRateLimiter();
  private readonly scratch = createSimulationScratch();
  private readonly tempInput = createEmptyInput();

  private simTime = 0;
  private tickCount = 0;
  private playerCounter = 1;
  private currentMatchUuid = crypto.randomUUID();
  private matchStartedAt = new Date();

  override onCreate(options?: ArenaJoinOptions): void {
    this.mode = validateGameMode(options?.mode);
    this.isPrivate = Boolean(options?.isPrivate);
    if (this.isPrivate) {
      const provided = typeof options?.roomCode === "string" ? options.roomCode.trim().toUpperCase() : "";
      this.roomCode = provided.length >= 4 ? provided.slice(0, 8) : generateRoomCode(6);
      // Do NOT call setPrivate(true): filterBy(["mode", "roomCode"]) already isolates
      // private rooms from public queues (which use roomCode=""), while allowing
      // joinOrCreate by exact roomCode to resolve reliably.
    }

    this.lifecycle = new MatchLifecycleController(this.mode);

    const state = new ArenaState();
    state.phase = this.lifecycle.phase;
    state.mode = this.mode;
    state.isPrivate = this.isPrivate;
    state.roomCode = this.roomCode;
    this.setState(state);

    this.resetPickupsSchema();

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

  override onJoin(client: Client, options?: ArenaJoinOptions): void {
    const vehicleId = validateVehicleId(options?.vehicleId) ?? "bruiser";
    const config = getVehicleConfig(vehicleId);
    const fallbackName = `DRIVER-${this.playerCounter++}`;
    const displayName = sanitizeDisplayName(options?.displayName, fallbackName);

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

    const persistentPlayerId =
      typeof options?.playerId === "string" && options.playerId.trim().length >= 6
        ? options.playerId.trim().slice(0, 64)
        : null;

    const runtime: ServerPlayerRuntime = {
      sessionId: client.sessionId,
      persistentPlayerId,
      displayName,
      config,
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

    const schema = new PlayerSchema();
    schema.sessionId = client.sessionId;
    schema.displayName = displayName;
    schema.vehicleId = config.id;
    schema.team = team;
    this.syncPlayerSchema(runtime, schema);
    this.state.players.set(client.sessionId, schema);

    // Full 6-player public lobby automatically triggers countdown
    if (
      !this.isPrivate &&
      this.lifecycle.phase === "WAITING" &&
      this.playersRuntime.size >= MATCH_CONSTANTS.MAX_PLAYERS
    ) {
      this.beginCountdown();
    }
  }

  override async onLeave(client: Client, consented: boolean): Promise<void> {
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
      this.playersRuntime.delete(client.sessionId);
      this.state.players.delete(client.sessionId);
      this.rateLimiter.remove(client.sessionId);

      // Reassign host if host departed
      if (this.hostId === client.sessionId) {
        const nextHost = this.playersRuntime.keys().next().value ?? "";
        this.hostId = nextHost;
        this.state.hostId = nextHost;
      }

      // Abort countdown if lobby drops below 1 player
      if (this.lifecycle.phase === "COUNTDOWN" && this.playersRuntime.size === 0) {
        this.lifecycle.transitionTo("WAITING");
      }
    }
  }

  override onDispose(): void {
    this.lifecycle.transitionTo("DISPOSED");
    this.playersRuntime.clear();
    this.weapons.clear();
    this.cooldowns.clear();
    this.boostPads.clear();
    this.rateLimiter.clear();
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
    if (this.mode === "tdm") {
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
    const positions: Array<{ x: number; z: number }> = [];
    for (const p of this.playersRuntime.values()) {
      if (p.sessionId === excludeId || !p.combat.alive) continue;
      if (this.mode === "tdm" && self && p.team === self.team) continue;
      positions.push({ x: p.physics.x, z: p.physics.z });
    }
    return positions;
  }

  private areFriendly(idA: string | null, idB: string | null): boolean {
    if (this.mode !== "tdm" || !idA || !idB || idA === idB) return false;
    const a = this.playersRuntime.get(idA);
    const b = this.playersRuntime.get(idB);
    if (!a || !b) return false;
    return a.team !== "none" && a.team === b.team;
  }

  private handleReadyMessage(client: Client, raw: unknown): void {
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
    if (this.lifecycle.phase !== "WAITING") return;
    if (client.sessionId !== this.hostId) return;
    if (this.playersRuntime.size < 1) return;
    this.beginCountdown();
  }

  private handleRematch(client: Client): void {
    if (this.lifecycle.phase !== "RESULTS") return;
    if (this.playersRuntime.size < 1) return;
    void client;
    this.resetMatchToWaiting();
  }

  private beginCountdown(): void {
    if (!this.lifecycle.transitionTo("COUNTDOWN")) return;
    this.currentMatchUuid = crypto.randomUUID();
    this.matchStartedAt = new Date();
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
      const spawns =
        this.mode === "tdm"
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
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime) return;

    if (!this.rateLimiter.allow(client.sessionId, MAX_INPUT_MSG_PER_SEC, Date.now())) {
      return;
    }

    const res = validateClientInput(raw, runtime.lastAckSeq, this.tempInput);
    if (!res.valid) return;

    runtime.lastAckSeq = res.seq;
    runtime.latestInput.throttle = res.input.throttle;
    runtime.latestInput.brake = res.input.brake;
    runtime.latestInput.steer = res.input.steer;
    runtime.latestInput.drift = res.input.drift;
    runtime.latestInput.boost = res.input.boost;
    runtime.firePrimary = res.firePrimary;
  }

  private handleActionMessage(client: Client, raw: unknown): void {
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
    const runtime = this.playersRuntime.get(client.sessionId);
    if (!runtime) return;

    const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
    const nextId = validateVehicleId(obj?.vehicleId);
    if (!nextId || nextId === runtime.config.id) return;

    const nextCfg = getVehicleConfig(nextId);
    runtime.config = nextCfg;
    const { x, y, z, yaw, boost } = runtime.physics;
    runtime.physics = createVehicleState(client.sessionId, nextCfg, x, y, z, yaw);
    runtime.physics.boost = boost;
    runtime.combat.maxHp = nextCfg.maxHp;
    runtime.combat.hp = Math.min(runtime.combat.hp, nextCfg.maxHp);
    runtime.physics.hp = runtime.combat.hp;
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

  private stepSimulation(dt: number, clockDt = dt): void {
    this.simTime += dt;
    this.tickCount++;

    const players = Array.from(this.playersRuntime.values());
    const lifecycleEvt = this.lifecycle.step(clockDt, this.buildParticipants());

    if (lifecycleEvt.transitioned && lifecycleEvt.to === "RESULTS" && lifecycleEvt.results) {
      this.state.winnerId = lifecycleEvt.results.winnerId ?? "";
      this.state.winnerName = lifecycleEvt.results.winnerName;
      this.state.winnerTeam = lifecycleEvt.results.winnerTeam;
      this.broadcast(NET_MESSAGES.MATCH_RESULTS, lifecycleEvt.results);

      // Persist completed match transactionally for players with persistent guest IDs
      if (matchPersistenceHandler) {
        const res = lifecycleEvt.results;
        const participants = res.standings
          .map((st, idx) => {
            const rt = this.playersRuntime.get(st.sessionId);
            if (!rt?.persistentPlayerId) return null;
            const won =
              res.mode === "tdm"
                ? st.team !== "none" && st.team === res.winnerTeam
                : st.sessionId === res.winnerId;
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
            mode: res.mode,
            arena: this.state.arena,
            winnerId: res.winnerId,
            winnerTeam: res.winnerTeam,
            teamAlphaScore: res.teamAlphaScore,
            teamBravoScore: res.teamBravoScore,
            endedInOvertime: res.endedInOvertime,
            durationSeconds: res.durationSeconds,
            startedAt: this.matchStartedAt,
            completedAt: new Date(),
            participants
          });
        }
      }
    }

    const canMove = this.lifecycle.movementEnabled;
    const canFight = this.lifecycle.combatEnabled;
    const canRespawn = this.lifecycle.respawnsAllowed;

    if (canMove) {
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
        stepVehicleSimulation(p.physics, p.latestInput, p.config, dt * slowMult, this.scratch);

        const groundY = sampleFoundryElevation(p.physics.x, p.physics.z);
        if (p.physics.y > groundY + 0.02 || p.physics.vy > 0.05) {
          p.physics.vy -= GRAVITY * dt;
          p.physics.y += p.physics.vy * dt;
          if (p.physics.y <= groundY) {
            p.physics.y = groundY;
            p.physics.vy = 0;
          }
        }

        resolveFoundryCollisions(p.physics, p.config.dimensions.collisionRadius, this.simTime, dt);

        const pad = this.boostPads.tryActivate(p.physics, p.config.boostSpeed, this.simTime);
        if (pad) {
          this.broadcast(NET_MESSAGES.BOOST_PAD, { playerId: p.sessionId, padId: pad.id });
        }

        const picked = this.pickups.tryCollect(p.physics, p.combat);
        if (picked) {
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
      }
    }

    // Update authoritative state schema
    const teamScores = computeTeamScores(this.buildParticipants());
    const fStatus = this.furnace.getStatus();
    this.state.phase = this.lifecycle.phase;
    this.state.matchTimeRemaining = this.lifecycle.timeRemaining;
    this.state.teamAlphaScore = teamScores.alpha;
    this.state.teamBravoScore = teamScores.bravo;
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

    const killer = killerId ? this.playersRuntime.get(killerId) : undefined;
    if (killer && killer.sessionId !== targetId) {
      killer.kills++;
      killer.score += MATCH_CONSTANTS.KILL_SCORE;
    }

    const assistNames: string[] = [];
    for (const aId of assistIds) {
      const helper = this.playersRuntime.get(aId);
      if (helper) {
        helper.assists++;
        helper.score += MATCH_CONSTANTS.ASSIST_SCORE;
        assistNames.push(helper.displayName);
      }
    }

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
