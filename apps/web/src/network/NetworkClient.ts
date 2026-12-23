import { Client, type Room } from "colyseus.js";
import {
  NET_MESSAGES,
  NETWORK_CONSTANTS,
  type ClientActionMessage,
  type ClientInputMessage,
  type NetEliminationEvent,
  type NetExplosionEvent,
  type NetHitEvent,
  type ServerPongMessage,
  type VehicleId,
  type VehicleInput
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

interface RawArenaState {
  phase: string;
  arena: string;
  maxPlayers: number;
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
  onStateSnapshot?: (state: {
    phase: string;
    tick: number;
    serverTimeMs: number;
    furnacePhase: string;
    furnaceCountdown: number;
    players: NetPlayerSnapshot[];
    projectiles: NetProjectileSnapshot[];
    mines: NetMineSnapshot[];
    pickups: NetPickupSnapshot[];
  }) => void;
  onExplosion?: (evt: NetExplosionEvent) => void;
  onHit?: (evt: NetHitEvent) => void;
  onElimination?: (evt: NetEliminationEvent) => void;
  onBoostPad?: (evt: { playerId: string; padId: string }) => void;
  onPickup?: (evt: { playerId: string; pickupId: string; weaponId: string | null }) => void;
}

const DEFAULT_WS_URL = `ws://localhost:${NETWORK_CONSTANTS.DEFAULT_SERVER_PORT}`;
const RECONNECT_STORAGE_KEY = "iron_drift_reconnect_token";

/**
 * Colyseus 0.16 multiplayer client wrapper handling:
 *  - Room join, reconnect token storage, and graceful disconnect
 *  - Sequenced input sending + pending input buffer for prediction/reconciliation
 *  - Live RTT ping measurement
 *  - Typed state snapshot dispatch
 */
export class NetworkClient {
  private readonly wsUrl: string;
  private readonly client: Client;
  private readonly callbacks: NetworkCallbacks;

  private room: Room<RawArenaState> | null = null;
  private status: ConnectionStatus = "DISCONNECTED";
  private pingMs = 0;
  private pingTimerId: number | null = null;
  private nextSeq = 1;
  private readonly pendingInputs: PendingInputRecord[] = [];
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

  async connect(displayName: string, vehicleId: VehicleId): Promise<boolean> {
    if (this.disposed) return false;
    this.setStatus("CONNECTING");

    try {
      const room = await this.client.joinOrCreate<RawArenaState>("arena", {
        displayName,
        vehicleId
      });
      this.attachRoom(room);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to reach server";
      this.setStatus("ERROR", message);
      return false;
    }
  }

  async tryReconnect(): Promise<boolean> {
    const token = sessionStorage.getItem(RECONNECT_STORAGE_KEY);
    if (!token) return false;

    this.setStatus("RECONNECTING");
    try {
      const room = await this.client.reconnect<RawArenaState>(token);
      this.attachRoom(room);
      return true;
    } catch {
      sessionStorage.removeItem(RECONNECT_STORAGE_KEY);
      this.setStatus("DISCONNECTED");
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
      // sessionStorage may be unavailable in restricted contexts
    }

    room.onStateChange((state) => {
      const players: NetPlayerSnapshot[] = [];
      state.players?.forEach((val) => {
        players.push({ ...val });
      });

      const projectiles: NetProjectileSnapshot[] = [];
      state.projectiles?.forEach((val) => {
        projectiles.push({ ...val });
      });

      const mines: NetMineSnapshot[] = [];
      state.mines?.forEach((val) => {
        mines.push({ ...val });
      });

      const pickups: NetPickupSnapshot[] = [];
      state.pickups?.forEach((val) => {
        pickups.push({ ...val });
      });

      this.callbacks.onStateSnapshot?.({
        phase: state.phase,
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

    room.onMessage(NET_MESSAGES.BOOST_PAD, (evt: { playerId: string; padId: string }) => {
      this.callbacks.onBoostPad?.(evt);
    });

    room.onMessage(
      NET_MESSAGES.PICKUP,
      (evt: { playerId: string; pickupId: string; weaponId: string | null }) => {
        this.callbacks.onPickup?.(evt);
      }
    );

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
      if (this.room) {
        this.room.send(NET_MESSAGES.PING, { clientTimeMs: Date.now() });
      }
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimerId !== null) {
      window.clearInterval(this.pingTimerId);
      this.pingTimerId = null;
    }
  }

  sendInput(input: VehicleInput, firePrimary: boolean, dt: number): number | null {
    if (!this.room || this.status !== "CONNECTED") return null;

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
    if (this.pendingInputs.length > 90) {
      this.pendingInputs.shift();
    }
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
    if (!this.room || this.status !== "CONNECTED") return;
    this.room.send(NET_MESSAGES.ACTION, { kind });
  }

  sendSelectVehicle(vehicleId: VehicleId): void {
    if (!this.room || this.status !== "CONNECTED") return;
    this.room.send(NET_MESSAGES.SELECT_VEHICLE, { vehicleId });
  }

  async disconnect(): Promise<void> {
    this.stopPingLoop();
    if (this.room) {
      await this.room.leave(true);
      this.room = null;
    }
    this.pendingInputs.length = 0;
    this.setStatus("DISCONNECTED");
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
