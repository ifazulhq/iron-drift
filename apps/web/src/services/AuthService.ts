import { NETWORK_CONSTANTS } from "@iron-drift/shared";

export interface PlayerStatsDto {
  readonly totalMatches: number;
  readonly wins: number;
  readonly losses: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly totalScore: number;
  readonly winRate: number;
}

export interface RecentMatchSummary {
  readonly matchUuid: string;
  readonly mode: string;
  readonly arena: string;
  readonly vehicleId: string;
  readonly team: string;
  readonly score: number;
  readonly kills: number;
  readonly deaths: number;
  readonly assists: number;
  readonly damageDealt: number;
  readonly placement: number;
  readonly won: boolean;
  readonly completedAt: string;
}

export interface LevelProgressDto {
  readonly level: number;
  readonly totalXp: number;
  readonly xpIntoLevel: number;
  readonly xpForNextLevel: number;
  readonly progressPct: number;
}

export interface ProgressionData {
  readonly accountLevel: LevelProgressDto;
  readonly mastery: ReadonlyArray<{
    readonly vehicleId: string;
    readonly displayName: string;
    readonly progress: LevelProgressDto;
  }>;
  readonly achievements: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly progress: number;
    readonly target: number;
    readonly xpReward: number;
    readonly unlocked: boolean;
    readonly unlockedAt: string | null;
    readonly rewardCosmeticId: string | null;
  }>;
  readonly ownedCosmetics: ReadonlyArray<{
    readonly cosmeticId: string;
    readonly source: string;
    readonly unlockedAt: string;
  }>;
  readonly season: {
    readonly id: string;
    readonly name: string;
    readonly challenges: ReadonlyArray<{
      readonly id: string;
      readonly title: string;
      readonly progress: number;
      readonly target: number;
      readonly xpReward: number;
      readonly completed: boolean;
    }>;
  };
}

export interface PlayerProfile {
  readonly id: string;
  readonly publicPlayerId?: string | null;
  readonly displayName: string;
  readonly avatarUrl?: string | null;
  readonly needsUsernameSetup?: boolean;
  readonly isGuest: boolean;
  readonly accountLevel: number;
  readonly xp: number;
  readonly stats: PlayerStatsDto;
  readonly recentMatches: readonly RecentMatchSummary[];
  readonly persistent: boolean;
}

const DEFAULT_HTTP_URL = `http://localhost:${NETWORK_CONSTANTS.DEFAULT_SERVER_PORT}`;

/**
 * Guest-first authentication client using server-managed HttpOnly SameSite cookies.
 * Automatically restores existing guest identity across browser reloads, or creates
 * a new guest account silently with zero registration friction.
 * Gracefully degrades to an ephemeral label if PostgreSQL/server is offline.
 */
export class AuthService {
  private readonly httpUrl: string;
  private profile: PlayerProfile | null = null;

  constructor(httpUrl?: string) {
    this.httpUrl = httpUrl ?? import.meta.env.VITE_SERVER_HTTP_URL ?? DEFAULT_HTTP_URL;
  }

  get currentProfile(): PlayerProfile | null {
    return this.profile;
  }

  async ensureGuestSession(): Promise<PlayerProfile> {
    try {
      const meRes = await fetch(`${this.httpUrl}/api/auth/me`, {
        method: "GET",
        credentials: "include"
      });
      if (meRes.ok) {
        const data = (await meRes.json()) as { profile: Omit<PlayerProfile, "persistent"> };
        this.profile = { ...data.profile, persistent: true };
        return this.profile;
      }

      if (meRes.status === 401) {
        const createRes = await fetch(`${this.httpUrl}/api/auth/guest`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        });
        if (createRes.ok) {
          const data = (await createRes.json()) as { profile: Omit<PlayerProfile, "persistent"> };
          this.profile = { ...data.profile, persistent: true };
          return this.profile;
        }
      }
    } catch {
      // Server or database unavailable; fall back to honest ephemeral guest label
    }

    const ephemeralName = `DRIVER-${Math.floor(100 + Math.random() * 899)}`;
    this.profile = {
      id: "",
      displayName: ephemeralName,
      isGuest: true,
      accountLevel: 1,
      xp: 0,
      stats: {
        totalMatches: 0,
        wins: 0,
        losses: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        damageDealt: 0,
        totalScore: 0,
        winRate: 0
      },
      recentMatches: [],
      persistent: false
    };
    return this.profile;
  }

  async updateDisplayName(displayName: string): Promise<{ ok: boolean; error?: string; profile?: PlayerProfile }> {
    try {
      const res = await fetch(`${this.httpUrl}/api/profile`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName })
      });
      const data = (await res.json()) as { profile?: Omit<PlayerProfile, "persistent">; error?: string };
      if (!res.ok || !data.profile) {
        return { ok: false, error: data.error ?? "Failed to update display name" };
      }
      this.profile = { ...data.profile, persistent: true };
      return { ok: true, profile: this.profile };
    } catch {
      return { ok: false, error: "Server unavailable" };
    }
  }

  async fetchProgression(): Promise<ProgressionData | null> {
    try {
      const res = await fetch(`${this.httpUrl}/api/progression`, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { progression?: ProgressionData };
      return data.progression ?? null;
    } catch {
      return null;
    }
  }

  async signInWithGoogle(
    credential: string
  ): Promise<{ ok: boolean; error?: string; profile?: PlayerProfile; isNewAccount?: boolean }> {
    try {
      const res = await fetch(`${this.httpUrl}/api/auth/google`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential })
      });
      const data = (await res.json()) as {
        profile?: Omit<PlayerProfile, "persistent">;
        isNewAccount?: boolean;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        return { ok: false, error: data.error ?? "Google sign-in failed" };
      }
      this.profile = { ...data.profile, persistent: true };
      return { ok: true, profile: this.profile, isNewAccount: Boolean(data.isNewAccount) };
    } catch {
      return { ok: false, error: "Server unavailable" };
    }
  }

  async fetchMetaGoogleEnabled(): Promise<boolean> {
    try {
      const res = await fetch(`${this.httpUrl}/api/meta`, { method: "GET" });
      if (!res.ok) return false;
      const data = (await res.json()) as { googleAuthEnabled?: boolean };
      return Boolean(data.googleAuthEnabled);
    } catch {
      return false;
    }
  }

  async sendPresenceHeartbeat(activity: "menu" | "in_match" | "spectating"): Promise<void> {
    if (!this.profile?.persistent) return;
    try {
      await fetch(`${this.httpUrl}/api/presence/heartbeat`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activity })
      });
    } catch {
      // ignore transient heartbeat drop
    }
  }

  sendOfflineBeacon(): void {
    if (!this.profile?.persistent || typeof navigator === "undefined" || !navigator.sendBeacon) {
      return;
    }
    try {
      const blob = new Blob(["{}"], { type: "application/json" });
      navigator.sendBeacon(`${this.httpUrl}/api/presence/offline`, blob);
    } catch {
      // ignore beacon failure
    }
  }

  async logout(): Promise<void> {
    try {
      await fetch(`${this.httpUrl}/api/auth/logout`, {
        method: "POST",
        credentials: "include"
      });
    } catch {
      // ignore network failure
    }
    this.profile = null;
  }
}
