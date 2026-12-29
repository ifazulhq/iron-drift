import http from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  ARENA_IDS,
  GAME_IDENTITY,
  GAME_MODES,
  LIMITED_TIME_EVENTS,
  NETWORK_CONSTANTS,
  VEHICLE_IDS,
  extractReplayHighlights,
  validateLeaderboardQuery,
  type ServerHealthResponse
} from "@iron-drift/shared";
import { loadServerConfig } from "./config.js";
import { FoundationRoom } from "./rooms/FoundationRoom.js";
import {
  ArenaRoom,
  findActiveRoomByCode,
  getActiveRoomSummaries,
  getStoredReplayById,
  getStoredReplaySummaries,
  setArenaMatchPersistenceHandler,
  setArenaSessionResolver
} from "./rooms/ArenaRoom.js";
import { PrismaPersistenceStore } from "./persistence/prismaStore.js";
import { ProgressionStore } from "./persistence/progressionStore.js";
import { CompetitiveStore } from "./persistence/competitiveStore.js";
import { PlayerService } from "./services/playerService.js";
import { sharedPresenceTracker } from "./presence/presenceTracker.js";
import {
  createHttpRateLimiter,
  securityHeadersMiddleware
} from "./security/httpSecurity.js";
import { serverMetrics } from "./monitoring/metrics.js";
import { verifyGoogleIdToken } from "./auth/googleAuth.js";
import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookie,
  buildSessionCookie,
  parseCookieHeader
} from "./auth/sessionCrypto.js";

const config = loadServerConfig();
const isProd = config.nodeEnv === "production";
const startTimeMs = Date.now();

const prismaStore = config.databaseUrl ? new PrismaPersistenceStore() : null;
const progressionStore = config.databaseUrl ? new ProgressionStore() : null;
const competitiveStore = config.databaseUrl ? new CompetitiveStore() : null;
const playerService = prismaStore ? new PlayerService(prismaStore) : null;

// Verify ArenaRoom player identity strictly from HttpOnly session cookie (prevents playerId spoofing)
setArenaSessionResolver(async (rawToken) => {
  if (!playerService) return null;
  const profile = await playerService.resolveSessionProfile(rawToken);
  return profile ? { id: profile.id, displayName: profile.displayName } : null;
});

if (progressionStore) {
  void progressionStore.seedReferenceData().catch((error) => {
    console.warn("[IRON DRIFT] Reference data seed skipped (DB unreachable):", error instanceof Error ? error.message : error);
  });
}

// Non-blocking transactional match result persistence, progression rewards & ranked Elo updates
setArenaMatchPersistenceHandler(async (input) => {
  if (!playerService) return;
  try {
    const res = await playerService.recordCompletedMatch(input);
    if (res.duplicate) {
      console.warn(`[IRON DRIFT] Ignored duplicate match persistence for ${input.matchUuid}`);
      return;
    }
    if (res.persisted && progressionStore) {
      await progressionStore.grantMatchRewards(input);
    }
    if (res.persisted && competitiveStore && input.isRanked) {
      await competitiveStore.applyRankedMatchResults(input);
    }
  } catch (error) {
    console.error("[IRON DRIFT] Failed to persist completed match:", error);
  }
});

const app = express();
app.disable("x-powered-by");
if (isProd) {
  app.set("trust proxy", 1);
}
app.use(securityHeadersMiddleware(isProd));
app.use(
  cors({
    origin: [...config.corsOrigins],
    credentials: true
  })
);
app.use(express.json({ limit: "64kb" }));
app.use((_req, _res, next) => {
  serverMetrics.recordHttpRequest();
  next();
});
app.use("/api/", createHttpRateLimiter({ maxRequests: 240, windowMs: 60_000, keyPrefix: "api" }));
app.use("/api/auth/guest", createHttpRateLimiter({ maxRequests: 25, windowMs: 60_000, keyPrefix: "guest" }));

app.get("/health", (_req, res) => {
  const payload: ServerHealthResponse = {
    status: "ok",
    service: `${GAME_IDENTITY.NAME} Server`,
    version: GAME_IDENTITY.VERSION,
    uptimeSeconds: Math.floor((Date.now() - startTimeMs) / 1000),
    timestamp: new Date().toISOString(),
    simulationHz: NETWORK_CONSTANTS.SIMULATION_HZ,
    stateSyncHz: NETWORK_CONSTANTS.STATE_SYNC_HZ
  };
  res.status(200).json(payload);
});

// Phase 12.1 — Live process memory, HTTP & 30 Hz simulation tick duration metrics
app.get("/api/metrics", (_req, res) => {
  const rooms = getActiveRoomSummaries();
  let totalPlayers = 0;
  let totalSpectators = 0;
  for (const r of rooms) {
    totalPlayers += r.playerCount;
    totalSpectators += r.spectatorCount;
  }
  res.status(200).json(
    serverMetrics.snapshot({
      activeRooms: rooms.length,
      totalPlayers,
      totalSpectators
    })
  );
});

app.get("/api/meta", (_req, res) => {
  res.status(200).json({
    game: GAME_IDENTITY.NAME,
    tagline: GAME_IDENTITY.TAGLINE,
    arena: GAME_IDENTITY.ARENA_NAME,
    arenas: ARENA_IDS,
    modes: GAME_MODES,
    vehicles: VEHICLE_IDS,
    limitedTimeEvents: LIMITED_TIME_EVENTS,
    databaseConfigured: Boolean(config.databaseUrl),
    googleAuthEnabled: Boolean(config.googleClientId)
  });
});

// Phase 11.6 — Match Replay list & reconstruction endpoint
app.get("/api/replays", (_req, res) => {
  res.status(200).json({ replays: getStoredReplaySummaries() });
});

app.get("/api/replays/:matchUuid", (req, res) => {
  const replay = getStoredReplayById(req.params.matchUuid);
  if (!replay) {
    res.status(404).json({ error: "Replay not found" });
    return;
  }
  res.status(200).json({
    replay,
    highlights: extractReplayHighlights(replay)
  });
});

// Guest identity creation (restores valid existing session cookie if present)
app.post("/api/auth/guest", async (req, res) => {
  if (!playerService) {
    res.status(503).json({ error: "Database not configured (DATABASE_URL missing)" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const existing = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (existing) {
      res.status(200).json({ profile: existing, restored: true });
      return;
    }

    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const issued = await playerService.createGuestSession(body.displayName);
    res.setHeader("Set-Cookie", buildSessionCookie(issued.rawToken, isProd));
    res.status(201).json({ profile: issued.profile, restored: false });
  } catch (error) {
    console.error("[IRON DRIFT] Guest session error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Google Sign-In (verifies Google Identity Services RS256 ID token cryptographically)
app.post("/api/auth/google", async (req, res) => {
  if (!playerService) {
    res.status(503).json({ error: "Database not configured (DATABASE_URL missing)" });
    return;
  }
  if (!config.googleClientId) {
    res.status(503).json({ error: "Google Sign-In is not configured (GOOGLE_CLIENT_ID missing)" });
    return;
  }
  try {
    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const credential = typeof body.credential === "string" ? body.credential : "";
    const verified = await verifyGoogleIdToken(credential, {
      expectedClientId: config.googleClientId
    });
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    const issued = await playerService.signInWithGoogle(
      verified.identity,
      cookies[SESSION_COOKIE_NAME]
    );
    sharedPresenceTracker.heartbeat(issued.profile.id, "menu");
    res.setHeader("Set-Cookie", buildSessionCookie(issued.rawToken, isProd));
    res.status(issued.isNewAccount ? 201 : 200).json({
      profile: issued.profile,
      isNewAccount: Boolean(issued.isNewAccount)
    });
  } catch (error) {
    console.error("[IRON DRIFT] Google sign-in error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Active player presence heartbeat (keeps online status green while idle in menus)
app.post("/api/presence/heartbeat", async (req, res) => {
  if (!playerService) {
    res.status(503).json({ ok: false });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ ok: false });
      return;
    }
    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const activity =
      body.activity === "in_match" || body.activity === "spectating" ? body.activity : "menu";
    sharedPresenceTracker.heartbeat(profile.id, activity);
    res.status(200).json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

// Instant offline sign-off endpoint triggered by navigator.sendBeacon on tab close
app.post("/api/presence/offline", async (req, res) => {
  if (!playerService) {
    res.status(200).json({ ok: true });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (profile) {
      sharedPresenceTracker.markOffline(profile.id);
    }
    res.status(200).json({ ok: true });
  } catch {
    res.status(200).json({ ok: true });
  }
});

// Public-safe player search by username or friendly ID-XXXXXX (never exposes emails)
app.get("/api/players/search", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const results = await competitiveStore.searchPlayers(q, profile.id, (id) =>
      sharedPresenceTracker.getStatus(id)
    );
    res.status(200).json({ results });
  } catch (error) {
    console.error("[IRON DRIFT] Player search error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Recover active guest profile & match history from HttpOnly session cookie
app.get("/api/auth/me", async (req, res) => {
  if (!playerService) {
    res.status(503).json({ error: "Database not configured (DATABASE_URL missing)" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    sharedPresenceTracker.heartbeat(profile.id, "menu");
    res.status(200).json({ profile });
  } catch (error) {
    console.error("[IRON DRIFT] Session recovery error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Update player display name
app.patch("/api/profile", async (req, res) => {
  if (!playerService) {
    res.status(503).json({ error: "Database not configured (DATABASE_URL missing)" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const result = await playerService.updatePlayerName(cookies[SESSION_COOKIE_NAME], body.displayName);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ profile: result.profile });
  } catch (error) {
    console.error("[IRON DRIFT] Profile update error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Full progression profile: level/XP, vehicle mastery, achievements, inventory, Season 0
app.get("/api/progression", async (req, res) => {
  if (!playerService || !progressionStore) {
    res.status(503).json({ error: "Database not configured (DATABASE_URL missing)" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const progression = await progressionStore.getPlayerProgression(profile.id);
    if (!progression) {
      res.status(404).json({ error: "Progression not found" });
      return;
    }
    res.status(200).json({ progression });
  } catch (error) {
    console.error("[IRON DRIFT] Progression fetch error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Revoke active session and clear HttpOnly cookie
app.post("/api/auth/logout", async (req, res) => {
  if (playerService) {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      await playerService.logoutSession(cookies[SESSION_COOKIE_NAME]);
    } catch (error) {
      console.error("[IRON DRIFT] Logout revocation error:", error);
    }
  }
  res.setHeader("Set-Cookie", buildClearSessionCookie(isProd));
  res.status(200).json({ ok: true });
});

// Phase 10.6 — Public paginated Global & Seasonal leaderboards (real persisted data)
app.get("/api/leaderboard", async (req, res) => {
  if (!competitiveStore) {
    res.status(503).json({ error: "Database not configured (DATABASE_URL missing)" });
    return;
  }
  try {
    const query = validateLeaderboardQuery(req.query.scope, req.query.page, req.query.limit);
    const seasonId = typeof req.query.seasonId === "string" && req.query.seasonId.trim().length > 0
      ? req.query.seasonId.trim()
      : undefined;
    const data = await competitiveStore.getLeaderboard(query, seasonId);
    res.status(200).json(data);
  } catch (error) {
    console.error("[IRON DRIFT] Leaderboard query error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Phase 10.1 & 10.7 — Live public & active room browser (private rooms & room codes never exposed)
app.get("/api/rooms", (_req, res) => {
  const rooms = getActiveRoomSummaries()
    .filter((r) => !r.isPrivate)
    .map((r) => ({
      roomId: r.roomId,
      mode: r.mode,
      arenaId: r.arenaId,
      isPrivate: false,
      isRanked: r.isRanked,
      phase: r.phase,
      playerCount: r.playerCount,
      maxPlayers: r.maxPlayers,
      spectatorCount: r.spectatorCount,
      locked: r.locked
    }));
  res.status(200).json({ rooms });
});

// Exact room-code lookup so friends join the host's exact room across any mode or arena
app.get("/api/rooms/by-code/:code", (req, res) => {
  const code = typeof req.params.code === "string" ? req.params.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{4,8}$/.test(code)) {
    res.status(400).json({ ok: false, error: "Invalid room code format" });
    return;
  }
  const found = findActiveRoomByCode(code);
  if (!found) {
    res.status(404).json({ ok: false, error: "Room code not found or match has ended" });
    return;
  }
  res.status(200).json({
    ok: true,
    room: {
      roomId: found.roomId,
      mode: found.mode,
      arenaId: found.arenaId,
      isPrivate: found.isPrivate,
      isRanked: found.isRanked,
      phase: found.phase,
      playerCount: found.playerCount,
      maxPlayers: found.maxPlayers,
      spectatorCount: found.spectatorCount,
      locked: found.locked
    }
  });
});

// Phase 10.4 — Friends & online presence API
app.get("/api/friends", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    sharedPresenceTracker.heartbeat(profile.id, "menu");
    const data = await competitiveStore.listFriends(profile.id, (id) =>
      sharedPresenceTracker.getStatus(id)
    );
    res.status(200).json(data);
  } catch (error) {
    console.error("[IRON DRIFT] Friends list error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.post("/api/friends/request", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const result = await competitiveStore.sendFriendRequest(profile.id, body.target);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json(result.data);
  } catch (error) {
    console.error("[IRON DRIFT] Friend request error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.post("/api/friends/respond", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const friendshipId = typeof body.friendshipId === "string" ? body.friendshipId : "";
    const action = body.action === "decline" ? "decline" : "accept";
    const result = await competitiveStore.respondFriendRequest(profile.id, friendshipId, action);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json(result.data);
  } catch (error) {
    console.error("[IRON DRIFT] Friend respond error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.delete("/api/friends/:targetPlayerId", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const removed = await competitiveStore.removeFriend(profile.id, req.params.targetPlayerId);
    res.status(200).json({ removed });
  } catch (error) {
    console.error("[IRON DRIFT] Friend remove error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

// Phase 10.3 — Party creation, join codes, membership & cleanup
app.get("/api/parties/me", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const party = await competitiveStore.getPlayerParty(profile.id, (id) =>
      sharedPresenceTracker.getStatus(id)
    );
    res.status(200).json({ party });
  } catch (error) {
    console.error("[IRON DRIFT] Party fetch error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.post("/api/parties", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const result = await competitiveStore.createParty(profile.id, (id) =>
      sharedPresenceTracker.getStatus(id)
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ party: result.data });
  } catch (error) {
    console.error("[IRON DRIFT] Party create error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.post("/api/parties/join", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const result = await competitiveStore.joinPartyByCode(profile.id, body.code, (id) =>
      sharedPresenceTracker.getStatus(id)
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(200).json({ party: result.data });
  } catch (error) {
    console.error("[IRON DRIFT] Party join error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.post("/api/parties/leave", async (req, res) => {
  if (!playerService || !competitiveStore) {
    res.status(503).json({ error: "Database not configured" });
    return;
  }
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const profile = await playerService.resolveSessionProfile(cookies[SESSION_COOKIE_NAME]);
    if (!profile) {
      res.status(401).json({ error: "No active session" });
      return;
    }
    await competitiveStore.leaveParty(profile.id);
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("[IRON DRIFT] Party leave error:", error);
    res.status(503).json({ error: "Database unavailable" });
  }
});

const httpServer = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer
  })
});

gameServer.define("foundation", FoundationRoom);
gameServer.define("arena", ArenaRoom).filterBy(["mode", "roomCode", "isRanked", "arenaId"]);

httpServer.listen(config.port, config.host, () => {
  console.log(
    `[IRON DRIFT] Server listening on http://${config.host}:${config.port} (env=${config.nodeEnv}, db=${Boolean(config.databaseUrl)}, googleAuth=${Boolean(config.googleClientId)}, vehicles=${VEHICLE_IDS.join(",")})`
  );
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[IRON DRIFT] Received ${signal}, shutting down gracefully...`);
  try {
    await gameServer.gracefullyShutdown(false);
    await prismaStore?.disconnect();
    await progressionStore?.disconnect();
    await competitiveStore?.disconnect();
    httpServer.close(() => {
      process.exit(0);
    });
  } catch (error) {
    console.error("[IRON DRIFT] Error during shutdown:", error);
    process.exit(1);
  }
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
