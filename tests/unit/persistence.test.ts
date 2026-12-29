import { describe, expect, it } from "vitest";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  generateSessionToken,
  hashSessionToken,
  parseCookieHeader,
  sanitizeGuestName,
  timingSafeHashEquals
} from "../../apps/server/src/auth/sessionCrypto.js";
import {
  computeWinRate,
  type MatchResultWriteInput,
  type PersistMatchOutcome,
  type PersistenceStore,
  type PlayerProfileDto,
  type PlayerRecord,
  type PlayerSessionRecord,
  type RecentMatchDto
} from "../../apps/server/src/persistence/types.js";
import { PlayerService } from "../../apps/server/src/services/playerService.js";

/**
 * In-memory PersistenceStore test double enforcing identical uniqueness,
 * expiry, revocation, and atomic match-result invariants as PrismaPersistenceStore.
 */
class InMemoryPersistenceStore implements PersistenceStore {
  private seq = 1;
  private readonly players = new Map<string, PlayerRecord>();
  private readonly sessions = new Map<string, PlayerSessionRecord>();
  private readonly matches = new Set<string>();
  private readonly stats = new Map<
    string,
    {
      totalMatches: number;
      wins: number;
      losses: number;
      kills: number;
      deaths: number;
      assists: number;
      damageDealt: number;
      totalScore: number;
    }
  >();
  private readonly history = new Map<string, RecentMatchDto[]>();
  failNext = false;

  private maybeFail(): void {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("Simulated database outage");
    }
  }

  async createGuestPlayer(displayName: string): Promise<PlayerRecord> {
    this.maybeFail();
    const id = `plr-${this.seq++}`;
    const record: PlayerRecord = {
      id,
      displayName,
      isGuest: true,
      accountLevel: 1,
      xp: 0,
      createdAt: new Date()
    };
    this.players.set(id, record);
    this.stats.set(id, {
      totalMatches: 0,
      wins: 0,
      losses: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      damageDealt: 0,
      totalScore: 0
    });
    this.history.set(id, []);
    return record;
  }

  async createSession(
    playerId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<PlayerSessionRecord> {
    this.maybeFail();
    const session: PlayerSessionRecord = {
      id: `ses-${this.seq++}`,
      playerId,
      tokenHash,
      expiresAt,
      revokedAt: null
    };
    this.sessions.set(tokenHash, session);
    return session;
  }

  async getSessionByTokenHash(tokenHash: string): Promise<PlayerSessionRecord | null> {
    this.maybeFail();
    return this.sessions.get(tokenHash) ?? null;
  }

  async touchSession(): Promise<void> {
    this.maybeFail();
  }

  async revokeSession(tokenHash: string, now: Date): Promise<boolean> {
    this.maybeFail();
    const existing = this.sessions.get(tokenHash);
    if (!existing || existing.revokedAt !== null) return false;
    this.sessions.set(tokenHash, { ...existing, revokedAt: now });
    return true;
  }

  async updateDisplayName(playerId: string, displayName: string): Promise<PlayerRecord | null> {
    this.maybeFail();
    const existing = this.players.get(playerId);
    if (!existing) return null;
    const updated = { ...existing, displayName };
    this.players.set(playerId, updated);
    return updated;
  }

  async getPlayerProfile(playerId: string, recentLimit = 10): Promise<PlayerProfileDto | null> {
    this.maybeFail();
    const player = this.players.get(playerId);
    if (!player) return null;
    const st = this.stats.get(playerId) ?? {
      totalMatches: 0,
      wins: 0,
      losses: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      damageDealt: 0,
      totalScore: 0
    };
    return {
      id: player.id,
      displayName: player.displayName,
      isGuest: player.isGuest,
      accountLevel: player.accountLevel,
      xp: player.xp,
      stats: { ...st, winRate: computeWinRate(st.wins, st.totalMatches) },
      recentMatches: (this.history.get(playerId) ?? []).slice(0, recentLimit)
    };
  }

  async persistCompletedMatch(input: MatchResultWriteInput): Promise<PersistMatchOutcome> {
    this.maybeFail();
    if (this.matches.has(input.matchUuid)) {
      return { persisted: false, duplicate: true };
    }
    this.matches.add(input.matchUuid);
    for (const p of input.participants) {
      const cur = this.stats.get(p.playerId) ?? {
        totalMatches: 0,
        wins: 0,
        losses: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        damageDealt: 0,
        totalScore: 0
      };
      cur.totalMatches++;
      if (p.won) cur.wins++;
      else cur.losses++;
      cur.kills += p.kills;
      cur.deaths += p.deaths;
      cur.assists += p.assists;
      cur.damageDealt += p.damageDealt;
      cur.totalScore += p.score;
      this.stats.set(p.playerId, cur);

      const list = this.history.get(p.playerId) ?? [];
      list.unshift({
        matchUuid: input.matchUuid,
        mode: input.mode,
        arena: input.arena,
        vehicleId: p.vehicleId,
        team: p.team,
        score: p.score,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        damageDealt: p.damageDealt,
        placement: p.placement,
        won: p.won,
        completedAt: input.completedAt.toISOString()
      });
      this.history.set(p.playerId, list);
    }
    return { persisted: true, duplicate: false, matchId: `m-${input.matchUuid}` };
  }
}

describe("Phase 7 — Guest Accounts, Sessions & Persistence", () => {
  it("generates CSPRNG tokens, stores only SHA-256 hashes, and builds secure HttpOnly cookies", () => {
    const t1 = generateSessionToken();
    const t2 = generateSessionToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(40);

    const h1 = hashSessionToken(t1);
    expect(h1).not.toBe(t1);
    expect(h1).toHaveLength(64);
    expect(timingSafeHashEquals(h1, hashSessionToken(t1))).toBe(true);
    expect(timingSafeHashEquals(h1, hashSessionToken(t2))).toBe(false);

    const prodCookie = buildSessionCookie(t1, true);
    expect(prodCookie).toContain("HttpOnly");
    expect(prodCookie).toContain("SameSite=None");
    expect(prodCookie).toContain("Secure");

    const devCookie = buildSessionCookie(t1, false);
    expect(devCookie).toContain("HttpOnly");
    expect(devCookie).toContain("SameSite=Lax");
    expect(devCookie).not.toContain("Secure");

    const parsed = parseCookieHeader(`foo=bar; iron_drift_session=${encodeURIComponent(t1)}`);
    expect(parsed.iron_drift_session).toBe(t1);

    const clearProd = buildClearSessionCookie(true);
    expect(clearProd).toContain("Max-Age=0");
    expect(clearProd).toContain("SameSite=None");
    expect(clearProd).toContain("Secure");
    expect(buildClearSessionCookie(false)).toContain("SameSite=Lax");
  });

  it("creates guest identity, recovers across reload, rejects expired and revoked sessions", async () => {
    const store = new InMemoryPersistenceStore();
    const service = new PlayerService(store);
    const t0 = new Date("2026-12-23T10:00:00Z");

    const issued = await service.createGuestSession("  Iron Racer! ", t0);
    expect(issued.profile.isGuest).toBe(true);
    expect(issued.profile.displayName).toBe("Iron Racer");

    // Browser reopen recovery
    const recovered = await service.resolveSessionProfile(
      issued.rawToken,
      new Date(t0.getTime() + 60_000)
    );
    expect(recovered?.id).toBe(issued.profile.id);

    // Expired session rejected (31 days later)
    const expired = await service.resolveSessionProfile(
      issued.rawToken,
      new Date(t0.getTime() + 31 * 24 * 60 * 60 * 1000)
    );
    expect(expired).toBeNull();

    // Revoked session rejected
    expect(await service.logoutSession(issued.rawToken, t0)).toBe(true);
    expect(await service.resolveSessionProfile(issued.rawToken, t0)).toBeNull();
  });

  it("persists completed matches transactionally, prevents duplicates, and computes win rate accurately", async () => {
    const store = new InMemoryPersistenceStore();
    const service = new PlayerService(store);

    const p1 = await service.createGuestSession("ALPHA");
    const p2 = await service.createGuestSession("BRAVO");

    const match: MatchResultWriteInput = {
      matchUuid: "uuid-match-001",
      mode: "ffa",
      arena: "THE FOUNDRY PIT",
      winnerId: p1.profile.id,
      winnerTeam: "none",
      teamAlphaScore: 0,
      teamBravoScore: 0,
      endedInOvertime: false,
      durationSeconds: 180,
      startedAt: new Date(),
      completedAt: new Date(),
      participants: [
        {
          playerId: p1.profile.id,
          vehicleId: "bruiser",
          team: "none",
          score: 300,
          kills: 3,
          deaths: 1,
          assists: 1,
          damageDealt: 420,
          placement: 1,
          won: true
        },
        {
          playerId: p2.profile.id,
          vehicleId: "viper",
          team: "none",
          score: 100,
          kills: 1,
          deaths: 3,
          assists: 0,
          damageDealt: 180,
          placement: 2,
          won: false
        }
      ]
    };

    const first = await service.recordCompletedMatch(match);
    expect(first.persisted).toBe(true);
    expect(first.duplicate).toBe(false);

    // Replay exact same matchUuid -> MUST be ignored idempotently
    const dup = await service.recordCompletedMatch(match);
    expect(dup.persisted).toBe(false);
    expect(dup.duplicate).toBe(true);

    const profile1 = await service.resolveSessionProfile(p1.rawToken);
    expect(profile1?.stats.totalMatches).toBe(1);
    expect(profile1?.stats.wins).toBe(1);
    expect(profile1?.stats.losses).toBe(0);
    expect(profile1?.stats.kills).toBe(3);
    expect(profile1?.stats.winRate).toBe(100);
    expect(profile1?.recentMatches).toHaveLength(1);

    const profile2 = await service.resolveSessionProfile(p2.rawToken);
    expect(profile2?.stats.totalMatches).toBe(1);
    expect(profile2?.stats.wins).toBe(0);
    expect(profile2?.stats.losses).toBe(1);
    expect(profile2?.stats.winRate).toBe(0);
  });

  it("validates display name updates and propagates database failures cleanly", async () => {
    const store = new InMemoryPersistenceStore();
    const service = new PlayerService(store);
    const issued = await service.createGuestSession("ROOKIE");

    expect(sanitizeGuestName("x")).toBeNull();
    const bad = await service.updatePlayerName(issued.rawToken, "!");
    expect(bad.ok).toBe(false);
    expect(bad.status).toBe(400);

    const good = await service.updatePlayerName(issued.rawToken, "ViperKing");
    expect(good.ok).toBe(true);
    expect(good.profile?.displayName).toBe("ViperKing");

    store.failNext = true;
    await expect(service.resolveSessionProfile(issued.rawToken)).rejects.toThrow(
      "Simulated database outage"
    );
  });
});
