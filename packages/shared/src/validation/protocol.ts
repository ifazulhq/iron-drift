import { sanitizeVehicleInput } from "../physics/input.js";
import type { VehicleInput } from "../physics/types.js";
import type { GameMode, VehicleId, WeaponId } from "../types/index.js";

export const NET_MESSAGES = {
  INPUT: "input",
  ACTION: "action",
  SELECT_VEHICLE: "select_vehicle",
  READY: "ready",
  START_MATCH: "start_match",
  REMATCH: "rematch",
  PING: "ping",
  PONG: "pong",
  EXPLOSION: "explosion",
  HIT: "hit",
  ELIMINATION: "elimination",
  MATCH_RESULTS: "match_results",
  BOOST_PAD: "boost_pad",
  PICKUP: "pickup",
  CHAT: "chat",
  UPDATE_LOADOUT: "update_loadout"
} as const;

export type ChatScope = "all" | "team";

export interface ClientChatMessage {
  readonly text: string;
  readonly scope: ChatScope;
}

export interface NetChatMessage {
  readonly id: number;
  readonly senderId: string;
  readonly senderName: string;
  readonly team: string;
  readonly scope: ChatScope;
  readonly isSpectator: boolean;
  readonly text: string;
  readonly sentAtMs: number;
}

export interface ClientInputMessage extends VehicleInput {
  readonly seq: number;
  readonly firePrimary: boolean;
}

export interface ClientActionMessage {
  readonly kind: "fire_special" | "use_ability";
}

export interface ClientPingMessage {
  readonly clientTimeMs: number;
}

export interface ServerPongMessage {
  readonly clientTimeMs: number;
  readonly serverTimeMs: number;
}

export interface NetExplosionEvent {
  readonly kind:
    | "rocket"
    | "mine"
    | "emp"
    | "vehicle_wreck"
    | "tesla_arc"
    | "orbital_strike"
    | "gravity_pulse";
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly ownerId: string | null;
}

export interface NetHitEvent {
  readonly kind:
    | "autocannon"
    | "rocket_splash"
    | "mine"
    | "emp"
    | "ram"
    | "furnace"
    | "tesla_arc"
    | "orbital_strike"
    | "gravity_pulse";
  readonly attackerId: string | null;
  readonly targetId: string;
  readonly damage: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface NetEliminationEvent {
  readonly victimId: string;
  readonly victimName: string;
  readonly killerId: string | null;
  readonly killerName: string | null;
  readonly assistIds: readonly string[];
  readonly assistNames: readonly string[];
  readonly source: string;
}

export interface ValidatedInputResult {
  readonly valid: boolean;
  readonly seq: number;
  readonly firePrimary: boolean;
  readonly input: VehicleInput;
}

/**
 * Validates and sanitizes an untrusted client input message.
 * Rejects non-objects, non-finite/negative/non-integer sequences, and duplicate/stale sequences.
 */
export function validateClientInput(
  raw: unknown,
  lastAcceptedSeq: number,
  outInput: VehicleInput
): ValidatedInputResult {
  if (typeof raw !== "object" || raw === null) {
    return { valid: false, seq: lastAcceptedSeq, firePrimary: false, input: outInput };
  }

  const msg = raw as Record<string, unknown>;
  const seq = msg.seq;
  if (typeof seq !== "number" || !Number.isInteger(seq) || seq <= lastAcceptedSeq || seq > lastAcceptedSeq + 10000) {
    return { valid: false, seq: lastAcceptedSeq, firePrimary: false, input: outInput };
  }

  const throttle = typeof msg.throttle === "number" ? msg.throttle : Number.NaN;
  const brake = typeof msg.brake === "number" ? msg.brake : Number.NaN;
  const steer = typeof msg.steer === "number" ? msg.steer : Number.NaN;

  // Reject outright NaN/Infinity poison values instead of silently coercing
  if (!Number.isFinite(throttle) || !Number.isFinite(brake) || !Number.isFinite(steer)) {
    return { valid: false, seq: lastAcceptedSeq, firePrimary: false, input: outInput };
  }

  sanitizeVehicleInput(
    {
      throttle,
      brake,
      steer,
      drift: Boolean(msg.drift),
      boost: Boolean(msg.boost)
    },
    outInput
  );

  return {
    valid: true,
    seq,
    firePrimary: Boolean(msg.firePrimary),
    input: outInput
  };
}

export function validateVehicleId(raw: unknown): VehicleId | null {
  if (
    raw === "viper" ||
    raw === "bruiser" ||
    raw === "titan" ||
    raw === "raptor" ||
    raw === "phantom" ||
    raw === "havoc" ||
    raw === "warden"
  ) {
    return raw;
  }
  return null;
}

export function validateGameMode(raw: unknown): GameMode {
  if (
    raw === "tdm" ||
    raw === "core_control" ||
    raw === "last_car_standing" ||
    raw === "chaos_rush"
  ) {
    return raw;
  }
  return "ffa";
}

export function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.replace(/[^\w\s-]/g, "").trim().slice(0, 20);
  return trimmed.length >= 2 ? trimmed : fallback;
}

/**
 * Sanitizes an untrusted live match chat message: strips control/zero-width chars,
 * collapses excessive whitespace, trims, and caps length at 140 characters.
 */
export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let cleaned = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (
      code < 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      code === 0xfeff
    ) {
      continue;
    }
    cleaned += raw[i] ?? "";
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, 140);
}

export function isWeaponIdString(raw: string): raw is WeaponId {
  return (
    raw === "autocannon" ||
    raw === "homing_rocket" ||
    raw === "proximity_mine" ||
    raw === "emp" ||
    raw === "nano_repair" ||
    raw === "tesla_arc" ||
    raw === "aegis_shield" ||
    raw === "orbital_strike" ||
    raw === "gravity_pulse"
  );
}

/**
 * Lightweight per-session message rate limiter protecting the Colyseus simulation loop.
 */
export class MessageRateLimiter {
  private readonly buckets = new Map<string, { windowStartMs: number; count: number }>();

  allow(sessionId: string, maxPerSecond: number, nowMs: number): boolean {
    const entry = this.buckets.get(sessionId);
    if (!entry || nowMs - entry.windowStartMs >= 1000) {
      this.buckets.set(sessionId, { windowStartMs: nowMs, count: 1 });
      return true;
    }
    if (entry.count >= maxPerSecond) {
      return false;
    }
    entry.count++;
    return true;
  }

  remove(sessionId: string): void {
    this.buckets.delete(sessionId);
  }

  clear(): void {
    this.buckets.clear();
  }
}
