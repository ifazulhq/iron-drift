export type PresenceActivity = "menu" | "in_match" | "spectating";

export interface PresenceSnapshot {
  readonly online: boolean;
  readonly activity: PresenceActivity | "offline";
  readonly lastSeenMs: number;
}

const PRESENCE_TTL_MS = 90_000;

/**
 * Real in-memory player presence tracker updated by authenticated HTTP activity
 * and live ArenaRoom socket lifecycle events.
 */
export class PresenceTracker {
  private readonly entries = new Map<
    string,
    { activity: PresenceActivity; lastSeenMs: number; roomCount: number }
  >();

  heartbeat(playerId: string, activity: PresenceActivity = "menu"): void {
    if (!playerId) return;
    const prev = this.entries.get(playerId);
    const keepRoom = prev && prev.roomCount > 0 ? prev.activity : activity;
    this.entries.set(playerId, {
      activity: prev && prev.roomCount > 0 ? keepRoom : activity,
      lastSeenMs: Date.now(),
      roomCount: prev?.roomCount ?? 0
    });
  }

  enterRoom(playerId: string, activity: "in_match" | "spectating"): void {
    if (!playerId) return;
    const prev = this.entries.get(playerId);
    this.entries.set(playerId, {
      activity,
      lastSeenMs: Date.now(),
      roomCount: (prev?.roomCount ?? 0) + 1
    });
  }

  leaveRoom(playerId: string): void {
    if (!playerId) return;
    const prev = this.entries.get(playerId);
    if (!prev) return;
    const nextCount = Math.max(0, prev.roomCount - 1);
    this.entries.set(playerId, {
      activity: nextCount > 0 ? prev.activity : "menu",
      lastSeenMs: Date.now(),
      roomCount: nextCount
    });
  }

  /** Instantly marks a player offline (called by navigator.sendBeacon on tab close). */
  markOffline(playerId: string): void {
    if (!playerId) return;
    const prev = this.entries.get(playerId);
    if (prev && prev.roomCount > 0) return;
    this.entries.delete(playerId);
  }

  getStatus(playerId: string): PresenceSnapshot {
    const entry = this.entries.get(playerId);
    if (!entry) {
      return { online: false, activity: "offline", lastSeenMs: 0 };
    }
    const isFresh = entry.roomCount > 0 || Date.now() - entry.lastSeenMs <= PRESENCE_TTL_MS;
    if (!isFresh) {
      return { online: false, activity: "offline", lastSeenMs: entry.lastSeenMs };
    }
    return {
      online: true,
      activity: entry.activity,
      lastSeenMs: entry.lastSeenMs
    };
  }
}

export const sharedPresenceTracker = new PresenceTracker();
