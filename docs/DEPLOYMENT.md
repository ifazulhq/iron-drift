# IRON DRIFT — Production Deployment & Operations Guide

## 1. Architecture Overview

| Component | Runtime | Default Port | Hosting Target |
|---|---|---|---|
| **Web Client / PWA** (`apps/web`) | Static Vite bundle + Nginx (`Dockerfile.web`) | `80` (mapped `8080`) | CDN / Vercel / Netlify / Docker Nginx |
| **Game Server** (`apps/server`) | Node.js 22 + Colyseus 0.16 (`Dockerfile.server`) | `2567` | Container host (Fly.io / Railway / Render / VPS) |
| **Database** (`database/prisma`) | PostgreSQL 16 (`postgres:16-alpine`) | `5432` | Managed Postgres (Neon / RDS / Supabase) or Docker |

## 2. Environment Variables

Copy `.env.example` to `.env` and populate production secrets:

### Server-Only (NEVER expose via `VITE_`)
- `NODE_ENV=production`
- `SERVER_HOST=0.0.0.0`
- `SERVER_PORT=2567`
- `DATABASE_URL=postgresql://<user>:<pass>@<host>:5432/iron_drift?schema=public`
- `SESSION_SECRET=<64-char random hex string>`
- `CORS_ORIGINS=https://your-domain.com` (comma-separated exact origins; no wildcards with credentials)
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` (used by `docker-compose.prod.yml`)

### Client-Safe (`VITE_` prefix)
- `VITE_APP_NAME=IRON DRIFT`
- `VITE_SERVER_HTTP_URL=https://api.your-domain.com`
- `VITE_SERVER_WS_URL=wss://api.your-domain.com`
- `VITE_ENABLE_WEBGPU=false` (recommended `false` for mobile WebGL 2 baseline compatibility)

## 3. Deploying with Production Docker Compose

```bash
# 1. Start PostgreSQL, Colyseus server, and Nginx web client
docker compose -f docker-compose.prod.yml up -d --build

# 2. Apply committed Prisma migrations against the production database
docker compose -f docker-compose.prod.yml exec server \
  pnpm exec prisma migrate deploy --schema=database/prisma/schema.prisma

# 3. Verify health & live metrics
curl -f http://localhost:2567/health
curl -f http://localhost:2567/api/metrics
```

## 4. HTTPS & WebSocket Reverse Proxy

Terminate TLS at your reverse proxy (Caddy, Nginx, Cloudflare, or managed platform ingress) so:
- Client origin uses `https://your-domain.com` (required for `Secure` HttpOnly cookies & PWA installability).
- Game WebSockets use `wss://api.your-domain.com` with `Upgrade: websocket` and `Connection: upgrade` headers forwarded to port `2567`.

## 5. Backups & Disaster Recovery

```bash
# Create compressed backup
pg_dump "$DATABASE_URL" --format=custom --file="iron_drift_$(date +%Y%m%d_%H%M%S).dump"

# Restore into target database
pg_restore --clean --if-exists --dbname="$DATABASE_URL" iron_drift_backup.dump
```

Schedule automated daily snapshots on your managed PostgreSQL provider and verify restore procedures before major schema migrations.

## 6. Monitoring Endpoints & Alerts

- `GET /health` — liveness check (`status`, `version`, `uptimeSeconds`, `simulationHz`, `stateSyncHz`).
- `GET /api/metrics` — memory (`rss`, `heapUsed`), `activeRooms`, `totalPlayers`, `totalSpectators`, `httpRequestsTotal`, `suspiciousEventsTotal`, and rolling 30 Hz simulation tick timing (`avgMs`, `p95Ms`, `maxMs`).
- Alert if `simTick.p95Ms > 25` (approaching the `33.33 ms` 30 Hz tick budget) or memory RSS approaches container limit.

## 7. Troubleshooting

- **Cookie not persisting across reloads:** ensure `CORS_ORIGINS` matches the exact client origin, `credentials: true` is kept, and HTTPS is enabled when `NODE_ENV=production` (`Secure` cookie attribute).
- **WebSocket connection fails on mobile:** verify `VITE_SERVER_WS_URL` uses `wss://` (mixed `ws://` is blocked on HTTPS pages).
- **Stale PWA assets after deploy:** `sw.js` and `manifest.webmanifest` are served with `Cache-Control: no-store`; bump `CACHE_NAME` in `apps/web/public/sw.js` when changing precached shell files.
