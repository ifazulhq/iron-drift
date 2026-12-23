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

  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    host: process.env.SERVER_HOST ?? "0.0.0.0",
    port,
    corsOrigins,
    databaseUrl: process.env.DATABASE_URL
  };
}
