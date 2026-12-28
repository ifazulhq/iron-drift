import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NETWORK_CONSTANTS } from "@iron-drift/shared";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env if present (does not override already-set environment variables)
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

export interface ServerConfig {
  readonly nodeEnv: string;
  readonly host: string;
  readonly port: number;
  readonly corsOrigins: readonly string[];
  readonly databaseUrl: string | undefined;
  readonly googleClientId: string | undefined;
}

export function loadServerConfig(): ServerConfig {
  const rawPort = Number.parseInt(process.env.SERVER_PORT ?? "", 10);
  const port = Number.isFinite(rawPort) && rawPort > 0
    ? rawPort
    : NETWORK_CONSTANTS.DEFAULT_SERVER_PORT;

  const rawOrigins = process.env.CORS_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173";
  const corsOrigins = rawOrigins
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const rawGoogleId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const config: ServerConfig = {
    nodeEnv: process.env.NODE_ENV ?? "development",
    host: process.env.SERVER_HOST ?? "0.0.0.0",
    port,
    corsOrigins,
    databaseUrl: process.env.DATABASE_URL,
    googleClientId: rawGoogleId.length > 0 ? rawGoogleId : undefined
  };

  if (config.nodeEnv === "production") {
    if (!config.databaseUrl) {
      console.warn("[IRON DRIFT][CONFIG] DATABASE_URL is missing in production — persistence/ranked disabled.");
    }
    if (corsOrigins.some((o) => o.includes("localhost") || o.includes("127.0.0.1"))) {
      console.warn("[IRON DRIFT][CONFIG] CORS_ORIGINS includes localhost in production.");
    }
    const secret = process.env.SESSION_SECRET ?? "";
    if (secret.length > 0 && secret.includes("change-me")) {
      console.warn("[IRON DRIFT][CONFIG] SESSION_SECRET still uses template placeholder value.");
    }
  }

  return config;
}
