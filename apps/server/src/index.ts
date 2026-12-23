import http from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  GAME_IDENTITY,
  NETWORK_CONSTANTS,
  VEHICLE_IDS,
  type ServerHealthResponse
} from "@iron-drift/shared";
import { loadServerConfig } from "./config.js";
import { FoundationRoom } from "./rooms/FoundationRoom.js";
import { ArenaRoom, setArenaMatchPersistenceHandler } from "./rooms/ArenaRoom.js";
import { PrismaPersistenceStore } from "./persistence/prismaStore.js";
import { ProgressionStore } from "./persistence/progressionStore.js";
import { PlayerService } from "./services/playerService.js";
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
const playerService = prismaStore ? new PlayerService(prismaStore) : null;

if (progressionStore) {
  void progressionStore.seedReferenceData().catch((error) => {
    console.warn("[IRON DRIFT] Reference data seed skipped (DB unreachable):", error instanceof Error ? error.message : error);
  });
}

// Non-blocking transactional match result persistence & progression reward hook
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
  } catch (error) {
    console.error("[IRON DRIFT] Failed to persist completed match:", error);
  }
});

const app = express();
app.disable("x-powered-by");
app.use(
  cors({
    origin: [...config.corsOrigins],
    credentials: true
  })
);
app.use(express.json());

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

app.get("/api/meta", (_req, res) => {
  res.status(200).json({
    game: GAME_IDENTITY.NAME,
    tagline: GAME_IDENTITY.TAGLINE,
    arena: GAME_IDENTITY.ARENA_NAME,
    vehicles: VEHICLE_IDS,
    databaseConfigured: Boolean(config.databaseUrl)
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

const httpServer = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer
  })
});

gameServer.define("foundation", FoundationRoom);
gameServer.define("arena", ArenaRoom).filterBy(["mode", "roomCode"]);

httpServer.listen(config.port, config.host, () => {
  console.log(
    `[IRON DRIFT] Server listening on http://${config.host}:${config.port} (env=${config.nodeEnv}, db=${Boolean(config.databaseUrl)}, vehicles=${VEHICLE_IDS.join(",")})`
  );
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[IRON DRIFT] Received ${signal}, shutting down gracefully...`);
  try {
    await gameServer.gracefullyShutdown(false);
    await prismaStore?.disconnect();
    await progressionStore?.disconnect();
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
