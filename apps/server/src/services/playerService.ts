import {
  SESSION_TTL_MS,
  generateGuestDisplayName,
  generateSessionToken,
  hashSessionToken,
  sanitizeGuestName
} from "../auth/sessionCrypto.js";
import type {
  MatchResultWriteInput,
  PersistMatchOutcome,
  PersistenceStore,
  PlayerProfileDto
} from "../persistence/types.js";

export interface IssuedGuestSession {
  readonly rawToken: string;
  readonly expiresAt: Date;
  readonly profile: PlayerProfileDto;
}

/**
 * Domain service orchestrating anonymous guest identity creation,
 * secure HttpOnly cookie session recovery/revocation, profile updates,
 * and idempotent transactional match persistence.
 */
export class PlayerService {
  constructor(private readonly store: PersistenceStore) {}

  async createGuestSession(
    preferredName?: unknown,
    now: Date = new Date()
  ): Promise<IssuedGuestSession> {
    const displayName = sanitizeGuestName(preferredName) ?? generateGuestDisplayName();
    const player = await this.store.createGuestPlayer(displayName);

    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await this.store.createSession(player.id, tokenHash, expiresAt);

    const profile = await this.store.getPlayerProfile(player.id);
    if (!profile) {
      throw new Error("Failed to load newly created guest profile");
    }

    return { rawToken, expiresAt, profile };
  }

  async resolveSessionProfile(
    rawToken: string | undefined,
    now: Date = new Date()
  ): Promise<PlayerProfileDto | null> {
    if (!rawToken || rawToken.length < 16) return null;

    const tokenHash = hashSessionToken(rawToken);
    const session = await this.store.getSessionByTokenHash(tokenHash);
    if (!session) return null;
    if (session.revokedAt !== null) return null;
    if (session.expiresAt.getTime() <= now.getTime()) return null;

    await this.store.touchSession(session.id, now);
    return this.store.getPlayerProfile(session.playerId);
  }

  async updatePlayerName(
    rawToken: string | undefined,
    nextName: unknown,
    now: Date = new Date()
  ): Promise<{ ok: boolean; status: number; error?: string; profile?: PlayerProfileDto }> {
    const profile = await this.resolveSessionProfile(rawToken, now);
    if (!profile) {
      return { ok: false, status: 401, error: "Invalid or expired session" };
    }
    const clean = sanitizeGuestName(nextName);
    if (!clean) {
      return { ok: false, status: 400, error: "Display name must be 2-20 valid characters" };
    }
    const updated = await this.store.updateDisplayName(profile.id, clean);
    if (!updated) {
      return { ok: false, status: 404, error: "Player not found" };
    }
    const nextProfile = await this.store.getPlayerProfile(profile.id);
    return {
      ok: true,
      status: 200,
      profile: nextProfile ?? { ...profile, displayName: clean }
    };
  }

  async logoutSession(rawToken: string | undefined, now: Date = new Date()): Promise<boolean> {
    if (!rawToken || rawToken.length < 16) return false;
    const tokenHash = hashSessionToken(rawToken);
    return this.store.revokeSession(tokenHash, now);
  }

  async recordCompletedMatch(input: MatchResultWriteInput): Promise<PersistMatchOutcome> {
    if (!input.matchUuid || input.matchUuid.trim().length === 0) {
      throw new Error("matchUuid is required for idempotent match persistence");
    }
    return this.store.persistCompletedMatch(input);
  }
}
