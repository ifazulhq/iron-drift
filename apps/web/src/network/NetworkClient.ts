import { Client, type Room } from "colyseus.js";
import {
  NET_MESSAGES,
  NETWORK_CONSTANTS,
  type ClientActionMessage,
  type ClientInputMessage,
  type ArenaId,
  type ChatScope,
  type GameMode,
  type MatchResultsSummary,
  type NetChatMessage,
  type NetEliminationEvent,
  type NetExplosionEvent,
  type NetHitEvent,
  type ServerPongMessage,
  type VehicleId,
  type VehicleInput,
  type VehicleLoadout
} from "@iron-drift/shared";

export type ConnectionStatus =
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "ERROR";

export interface NetPlayerSnapshot {
  sessionId: string;
  displayName: string;
  vehicleId: string;
  loadoutJson?: string;
  team: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  yawRate: number;
  speed: number;
  boost: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isDrifting: boolean;
  isBoosting: boolean;
  visualRearYawDeg: number;
  visualBodyRollDeg: number;
  visualBodyPitchDeg: number;
  visualWheelSteerDeg: number;
  wheelSpinRad: number;
  specialWeapon: string;
  abilityCooldown: number;
  abilityActive: boolean;
  slowed: boolean;
  invulnerable: boolean;
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  damageDealt: number;
  ready: boolean;
  lastAckSeq: number;
  connected: boolean;
}

export interface NetProjectileSnapshot {
  id: string;
  kind: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface NetMineSnapshot {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  armed: boolean;
}

export interface NetPickupSnapshot {
  id: string;
  x: number;
  y: number;
  z: number;
  slotType: string;
  weaponId: string;
  available: boolean;
}

export interface NetArenaSnapshot {
  phase: string;
  mode: string;
  arenaId: string;
  dynamicEventType: string;
  dynamicEventLabel: string;
  dynamicElapsedSec: number;
  isPrivate: boolean;
  isRanked: boolean;
  spectatorCount: number;
  roomCode: string;
  hostId: string;
  targetPlayers: number;
  matchTimeRemaining: number;
  teamAlphaScore: number;
  teamBravoScore: number;
  winnerId: string;
  winnerName: string;
  winnerTeam: string;
  tick: number;
  serverTimeMs: number;
  furnacePhase: string;
  furnaceCountdown: number;
  players: NetPlayerSnapshot[];
  projectiles: NetProjectileSnapshot[];
  mines: NetMineSnapshot[];
  pickups: NetPickupSnapshot[];
}

interface RawArenaState {
  phase: string;
  mode: string;
  arenaId: string;
  dynamicEventType: string;
  dynamicEventLabel: string;
  dynamicElapsedSec: number;
  isPrivate: boolean;
  isRanked: boolean;
  spectatorCount: number;
  roomCode: string;
  hostId: string;
  arena: string;
  maxPlayers: number;
  targetPlayers: number;
  matchTimeRemaining: number;
  teamAlphaScore: number;
  teamBravoScore: number;
  winnerId: string;
  winnerName: string;
  winnerTeam: string;
  tick: number;
  serverTimeMs: number;
  furnacePhase: string;
  furnaceCountdown: number;
  players: { forEach: (cb: (val: NetPlayerSnapshot, key: string) => void) => void };
  projectiles: { forEach: (cb: (val: NetProjectileSnapshot, key: string) => void) => void };
  mines: { forEach: (cb: (val: NetMineSnapshot, key: string) => void) => void };
  pickups: { forEach: (cb: (val: NetPickupSnapshot, key: string) => void) => void };
}

export interface PendingInputRecord {
  readonly seq: number;
  readonly dt: number;
  readonly input: VehicleInput;
}

export interface NetworkCallbacks {
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  onStateSnapshot?: (state: NetArenaSnapshot) => void;
  onExplosion?: (evt: NetExplosionEvent) => void;
  onHit?: (evt: NetHitEvent) => void;
  onElimination?: (evt: NetEliminationEvent) => void;
  onMatchResults?: (results: MatchResultsSummary) => void;
  onBoostPad?: (evt: { playerId: string; padId: string }) => void;
  onPickup?: (evt: { playerId: string; pickupId: string; weaponId: string | null }) => void;
  onChat?: (msg: NetChatMessage) => void;
}

export interface ConnectOptions {
  readonly displayName: string;
  readonly vehicleId: VehicleId;
  readonly mode: GameMode;
  readonly arenaId?: ArenaId;
  readonly isPrivate?: boolean;
  readonly isRanked?: boolean;
  readonly spectator?: boolean;
  readonly roomId?: string;
  readonly roomCode?: string;
  readonly playerId?: string;
  readonly targetPlayers?: number;
  readonly loadout?: VehicleLoadout;
}

const DEFAULT_WS_URL = `ws://localhost:${NETWORK_CONSTANTS.DEFAULT_SERVER_PORT}`;
const DEFAULT_HTTP_URL = `http://localhost:${NETWORK_CONSTANTS.DEFAULT_SERVER_PORT}`;
const RECONNECT_STORAGE_KEY = "iron_drift_reconnect_token";

export interface RoomLookupDto {
  readonly roomId: string;
  readonly mode: GameMode;
  readonly arenaId: ArenaId;
  readonly isPrivate: boolean;
  readonly isRanked: boolean;
  readonly phase: string;
  readonly playerCount: number;
  readonly maxPlayers: number;
  readonly spectatorCount: number;
  readonly locked: boolean;
}

export function resolveServerHttpUrl(wsUrl?: string): string {
  const explicit = import.meta.env.VITE_SERVER_HTTP_URL as string | undefined;
  if (explicit && explicit.trim().length > 0) {
    return explicit.trim().replace(/\/$/, "");
  }
  const targetWs = wsUrl ?? (import.meta.env.VITE_SERVER_WS_URL as string | undefined) ?? DEFAULT_WS_URL;
  if (targetWs.startsWith("wss://")) return `https://${targetWs.slice(6)}`.replace(/\/$/, "");
  if (targetWs.startsWith("ws://")) return `http://${targetWs.slice(5)}`.replace(/\/$/, "");
  return DEFAULT_HTTP_URL;
}

/**
 * Lightweight pre-flight health probe so the UI never dumps players onto a frozen
 * Multiplayer scene when the local/remote Colyseus server is offline.
 */
export async function checkServerHealth(timeoutMs = 1500, httpUrl?: string): Promise<boolean> {
  const base = (httpUrl ?? resolveServerHttpUrl()).replace(/\/$/, "");
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/health`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store"
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Resolves an exact private room code into its Colyseus roomId across any mode/arena
 * so join-by-code never silently spawns a mismatched empty room.
 */
export async function lookupRoomByCode(
  code: string,
  httpUrl?: string
): Promise<{ ok: true; room: RoomLookupDto } | { ok: false; error: string; offline?: boolean }> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(normalized)) {
    return { ok: false, error: "Enter a valid 4–8 character room code." };
  }
  const base = (httpUrl ?? resolveServerHttpUrl()).replace(/\/$/, "");
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${base}/api/rooms/by-code/${encodeURIComponent(normalized)}`, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store"
    });
    if (res.status === 404) {
      return { ok: false, error: `Room code ${normalized} was not found or has ended.` };
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body.error ?? `Unable to look up room ${normalized}.` };
    }
    const body = (await res.json()) as { ok?: boolean; room?: RoomLookupDto };
    if (!body.ok || !body.room) {
      return { ok: false, error: `Room code ${normalized} was not found.` };
    }
    return { ok: true, room: body.room };
  } catch {
    return { ok: false, error: "Game server is offline or unreachable.", offline: true };
  } finally {
    window.clearTimeout(timer);
  }
}

export class NetworkClient {
  private readonly wsUrl: string;
  private readonly client: Client;
  private readonly callbacks: NetworkCallbacks;

  private room: Room<RawArenaState> | null = null;
  private status: ConnectionStatus = "DISCONNECTED";
  private pingMs = 0;
  private pingTimerId: number | null = null;
  private nextSeq = 1;
  private pendingInputs: PendingInputRecord[] = [];
  private isSpectatorSession = false;
  private disposed = false;

  constructor(callbacks: NetworkCallbacks = {}, wsUrl?: string) {
    this.callbacks = callbacks;
    this.wsUrl = wsUrl ?? import.meta.env.VITE_SERVER_WS_URL ?? DEFAULT_WS_URL;
    this.client = new Client(this.wsUrl);
  }

  get connectionStatus(): ConnectionStatus {
    return this.status;
  }

  get currentPingMs(): number {
    return this.pingMs;
  }

  get sessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  get roomId(): string | null {
    return this.room?.roomId ?? null;
  }

  get unacknowledgedInputs(): readonly PendingInputRecord[] {
    return this.pendingInputs;
  }

  private setStatus(status: ConnectionStatus, detail?: string): void {
    this.status = status;
    this.callbacks.onStatusChange?.(status, detail);
  }

  async connect(opts: ConnectOptions): Promise<boolean> {
    if (this.disposed) return false;
    await this.disconnect();
    this.setStatus("CONNECTING");

    try {
      this.isSpectatorSession = Boolean(opts.spectator);
      let room: Room<RawArenaState>;

      if (opts.spectator && opts.roomId) {
        room = await this.client.joinById<RawArenaState>(opts.roomId, {
          spectator: true,
          playerId: opts.playerId ?? ""
        });
      } else {
        const normalizedCode = opts.roomCode?.trim().toUpperCase() ?? "";
        const payload = {
          displayName: opts.displayName,
          vehicleId: opts.vehicleId,
          mode: opts.mode,
          arenaId: opts.arenaId ?? "foundry_pit",
          isPrivate: Boolean(opts.isPrivate),
          isRanked: Boolean(opts.isRanked),
          roomCode: normalizedCode,
          playerId: opts.playerId ?? "",
          targetPlayers: opts.targetPlayers,
          loadout: opts.loadout
        };
        if (normalizedCode && !opts.roomId) {
          const lookup = await lookupRoomByCode(normalizedCode, resolveServerHttpUrl(this.wsUrl));
          if (!lookup.ok) {
            this.setStatus("ERROR", lookup.error);
            return false;
          }
          if (lookup.room.locked || lookup.room.playerCount >= lookup.room.maxPlayers) {
            this.setStatus("ERROR", `Room ${normalizedCode} is full.`);
            return false;
          }
          room = await this.client.joinById<RawArenaState>(lookup.room.roomId, {
            ...payload,
            mode: lookup.room.mode,
            arenaId: lookup.room.arenaId,
            isPrivate: lookup.room.isPrivate,
            isRanked: lookup.room.isRanked
          });
        } else if (opts.roomId) {
          room = await this.client.joinById<RawArenaState>(opts.roomId, payload);
        } else {
          room = opts.isPrivate
            ? await this.client.create<RawArenaState>("arena", payload)
            : await this.client.joinOrCreate<RawArenaState>("arena", payload);
        }
      }
      this.attachRoom(room);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to reach server";
      this.setStatus("ERROR", message);
      return false;
    }
  }

  private attachRoom(room: Room<RawArenaState>): void {
    this.room = room;
    this.pendingInputs.length = 0;
    this.nextSeq = 1;

    try {
      sessionStorage.setItem(RECONNECT_STORAGE_KEY, room.reconnectionToken);
    } catch {
      // ignore storage restrictions
    }

    room.onStateChange((state) => {
      const players: NetPlayerSnapshot[] = [];
      state.players?.forEach((val) => players.push({ ...val }));

      const projectiles: NetProjectileSnapshot[] = [];
      state.projectiles?.forEach((val) => projectiles.push({ ...val }));

      const mines: NetMineSnapshot[] = [];
      state.mines?.forEach((val) => mines.push({ ...val }));

      const pickups: NetPickupSnapshot[] = [];
      state.pickups?.forEach((val) => pickups.push({ ...val }));

      this.callbacks.onStateSnapshot?.({
        phase: state.phase,
        mode: state.mode,
        arenaId: state.arenaId || "foundry_pit",
        dynamicEventType: state.dynamicEventType || "none",
        dynamicEventLabel: state.dynamicEventLabel || "STABLE",
        dynamicElapsedSec: state.dynamicElapsedSec ?? 0,
        isPrivate: state.isPrivate,
        isRanked: Boolean(state.isRanked),
        spectatorCount: state.spectatorCount ?? 0,
        roomCode: state.roomCode,
        hostId: state.hostId,
        targetPlayers: state.targetPlayers || state.maxPlayers || 6,
        matchTimeRemaining: state.matchTimeRemaining,
        teamAlphaScore: state.teamAlphaScore,
        teamBravoScore: state.teamBravoScore,
        winnerId: state.winnerId,
        winnerName: state.winnerName,
        winnerTeam: state.winnerTeam,
        tick: state.tick,
        serverTimeMs: state.serverTimeMs,
        furnacePhase: state.furnacePhase,
        furnaceCountdown: state.furnaceCountdown,
        players,
        projectiles,
        mines,
        pickups
      });
    });

    room.onMessage(NET_MESSAGES.PONG, (msg: ServerPongMessage) => {
      if (typeof msg?.clientTimeMs === "number") {
        this.pingMs = Math.max(0, Math.round(Date.now() - msg.clientTimeMs));
      }
    });
    room.onMessage(NET_MESSAGES.EXPLOSION, (evt: NetExplosionEvent) => {
      this.callbacks.onExplosion?.(evt);
    });
    room.onMessage(NET_MESSAGES.HIT, (evt: NetHitEvent) => {
      this.callbacks.onHit?.(evt);
    });
    room.onMessage(NET_MESSAGES.ELIMINATION, (evt: NetEliminationEvent) => {
      this.callbacks.onElimination?.(evt);
    });
    room.onMessage(NET_MESSAGES.MATCH_RESULTS, (results: MatchResultsSummary) => {
      this.callbacks.onMatchResults?.(results);
    });
    room.onMessage(NET_MESSAGES.BOOST_PAD, (evt: { playerId: string; padId: string }) => {
      this.callbacks.onBoostPad?.(evt);
    });
    room.onMessage(
      NET_MESSAGES.PICKUP,
      (evt: { playerId: string; pickupId: string; weaponId: string | null }) => {
        this.callbacks.onPickup?.(evt);
      }
    );
    room.onMessage(NET_MESSAGES.CHAT, (msg: NetChatMessage) => {
      this.callbacks.onChat?.(msg);
    });

    room.onLeave((code) => {
      this.stopPingLoop();
      if (code === 1000) {
        sessionStorage.removeItem(RECONNECT_STORAGE_KEY);
        this.setStatus("DISCONNECTED");
      } else {
        this.setStatus("RECONNECTING", `Connection dropped (${code})`);
      }
    });

    room.onError((code, message) => {
      this.setStatus("ERROR", `${code}: ${message ?? "Room error"}`);
    });

    this.startPingLoop();
    this.setStatus("CONNECTED");
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimerId = window.setInterval(() => {
      if (this.room) this.room.send(NET_MESSAGES.PING, { clientTimeMs: Date.now() });
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimerId !== null) {
      window.clearInterval(this.pingTimerId);
      this.pingTimerId = null;
    }
  }

  sendInput(input: VehicleInput, firePrimary: boolean, dt: number): number | null {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return null;
    const seq = this.nextSeq++;
    const payload: ClientInputMessage = {
      seq,
      throttle: input.throttle,
      brake: input.brake,
      steer: input.steer,
      drift: input.drift,
      boost: input.boost,
      firePrimary
    };
    this.room.send(NET_MESSAGES.INPUT, payload);
    this.pendingInputs.push({
      seq,
      dt,
      input: {
        throttle: input.throttle,
        brake: input.brake,
        steer: input.steer,
        drift: input.drift,
        boost: input.boost
      }
    });
    if (this.pendingInputs.length > 90) this.pendingInputs.shift();
    return seq;
  }

  acknowledgeInputs(lastAckSeq: number): void {
    while (this.pendingInputs.length > 0) {
      const head = this.pendingInputs[0];
      if (!head || head.seq > lastAckSeq) break;
      this.pendingInputs.shift();
    }
  }

  sendAction(kind: ClientActionMessage["kind"]): void {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return;
    this.room.send(NET_MESSAGES.ACTION, { kind });
  }

  sendSelectVehicle(vehicleId: VehicleId): void {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return;
    this.room.send(NET_MESSAGES.SELECT_VEHICLE, { vehicleId });
  }

  sendUpdateLoadout(loadout: VehicleLoadout): void {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return;
    this.room.send(NET_MESSAGES.UPDATE_LOADOUT, loadout);
  }

  sendReady(ready: boolean): void {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return;
    this.room.send(NET_MESSAGES.READY, { ready });
  }

  sendStartMatch(): void {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return;
    this.room.send(NET_MESSAGES.START_MATCH, {});
  }

  sendRematch(): void {
    if (!this.room || this.status !== "CONNECTED" || this.isSpectatorSession) return;
    this.room.send(NET_MESSAGES.REMATCH, {});
  }

  sendChat(text: string, scope: ChatScope = "all"): void {
    if (!this.room || this.status !== "CONNECTED") return;
    this.room.send(NET_MESSAGES.CHAT, { text, scope });
  }

  async disconnect(): Promise<void> {
    this.stopPingLoop();
    if (this.room) {
      await this.room.leave(true);
      this.room = null;
    }
    this.pendingInputs.length = 0;
  }

  destroy(): void {
    this.disposed = true;
    this.stopPingLoop();
    if (this.room) {
      void this.room.leave(true);
      this.room = null;
    }
    this.pendingInputs.length = 0;
  }
}
