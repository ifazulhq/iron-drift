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
import { ArenaRoom } from "./rooms/ArenaRoom.js";

const config = loadServerConfig();
const startTimeMs = Date.now();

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
    `[IRON DRIFT] Server listening on http://${config.host}:${config.port} (env=${config.nodeEnv}, vehicles=${VEHICLE_IDS.join(",")})`
  );
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[IRON DRIFT] Received ${signal}, shutting down gracefully...`);
  try {
    await gameServer.gracefullyShutdown(false);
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
