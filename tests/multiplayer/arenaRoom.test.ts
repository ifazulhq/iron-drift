import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import type { Client as ColyseusClientType, Room } from "../../apps/web/node_modules/colyseus.js/build/cjs/index.js";
import { NET_MESSAGES } from "../../packages/shared/src/index.js";

const requireFromWeb = createRequire(path.resolve(process.cwd(), "apps/web/package.json"));
const { Client: ColyseusClient } = requireFromWeb("colyseus.js") as {
  Client: typeof ColyseusClientType;
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealth(url: string, timeoutMs = 8000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until server boots
    }
    await wait(120);
  }
  throw new Error(`Server did not become healthy at ${url} within ${timeoutMs}ms`);
}

describe("Phase 4 — Authoritative 6-Player ArenaRoom Multiplayer", () => {
  const testPort = 2699;
  const httpUrl = `http://127.0.0.1:${testPort}`;
  const wsUrl = `ws://127.0.0.1:${testPort}`;
  let serverProc: ChildProcess | null = null;

  beforeAll(async () => {
    serverProc = spawn("node", ["apps/server/dist/index.js"], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "test",
        SERVER_HOST: "127.0.0.1",
        SERVER_PORT: String(testPort)
      },
      stdio: "pipe"
    });
    await waitForHealth(`${httpUrl}/health`);
  }, 15000);

  afterAll(async () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill("SIGTERM");
      await wait(250);
      if (!serverProc.killed) serverProc.kill("SIGKILL");
    }
  });

  it("supports 6 concurrent real clients, rejects a 7th into a new room, and cleans up on leave", async () => {
    const rooms: Room[] = [];
    const vehicles = ["viper", "bruiser", "titan", "viper", "bruiser", "titan"];

    for (let i = 0; i < 6; i++) {
      const client = new ColyseusClient(wsUrl);
      const room = await client.joinOrCreate("arena", {
        displayName: `TESTER-${i + 1}`,
        vehicleId: vehicles[i]
      });
      rooms.push(room);
    }

    await wait(250);
    const firstState = rooms[0]?.state as { players?: { size: number } };
    expect(firstState?.players?.size).toBe(6);

    // 7th client cannot enter the full 6-player room -> Colyseus allocates a separate room
    const seventhClient = new ColyseusClient(wsUrl);
    const overflowRoom = await seventhClient.joinOrCreate("arena", {
      displayName: "OVERFLOW",
      vehicleId: "viper"
    });
    expect(overflowRoom.roomId).not.toBe(rooms[0]?.roomId);
    await overflowRoom.leave(true);

    for (const r of rooms) {
      await r.leave(true);
    }
    await wait(200);
  }, 15000);

  it("acknowledges sequenced inputs, moves authoritatively, rejects invalid/duplicate input, and responds to ping", async () => {
    const c1 = new ColyseusClient(wsUrl);
    const c2 = new ColyseusClient(wsUrl);
    const r1 = await c1.joinOrCreate("arena", { displayName: "DRIVER-A", vehicleId: "viper" });
    const r2 = await c2.joinOrCreate("arena", { displayName: "DRIVER-B", vehicleId: "titan" });
    r1.onMessage(NET_MESSAGES.PICKUP, () => undefined);
    r2.onMessage(NET_MESSAGES.PICKUP, () => undefined);

    await wait(220);

    const state1 = r1.state as {
      players: Map<string, { x: number; z: number; speed: number; lastAckSeq: number; hp: number }>;
      pickups: Map<string, { available: boolean }>;
    };
    const p1Before = state1.players.get(r1.sessionId);
    expect(p1Before).toBeDefined();
    expect(state1.pickups.size).toBe(8);

    const startX = p1Before?.x ?? 0;
    const startZ = p1Before?.z ?? 0;

    // Send poisoned input (NaN throttle) — must be rejected
    r1.send(NET_MESSAGES.INPUT, {
      seq: 1,
      throttle: Number.NaN,
      brake: 0,
      steer: 0,
      drift: false,
      boost: false,
      firePrimary: false
    });

    // Send valid accelerating + firing inputs
    for (let seq = 1; seq <= 15; seq++) {
      r1.send(NET_MESSAGES.INPUT, {
        seq,
        throttle: 1,
        brake: 0,
        steer: 0,
        drift: false,
        boost: true,
        firePrimary: true
      });
      await wait(34);
    }

    // Send duplicate stale seq — must NOT overwrite lastAckSeq
    r1.send(NET_MESSAGES.INPUT, {
      seq: 5,
      throttle: 0,
      brake: 1,
      steer: 1,
      drift: true,
      boost: false,
      firePrimary: false
    });

    await wait(250);

    const p1After = state1.players.get(r1.sessionId);
    expect(p1After).toBeDefined();
    expect(p1After?.lastAckSeq).toBe(15);
    const movedDist = Math.hypot((p1After?.x ?? 0) - startX, (p1After?.z ?? 0) - startZ);
    expect(movedDist).toBeGreaterThan(2.0);
    expect(Number.isFinite(p1After?.x ?? Number.NaN)).toBe(true);
    expect(Number.isFinite(p1After?.z ?? Number.NaN)).toBe(true);

    // Ping/pong RTT contract check
    const pong = await new Promise<{ clientTimeMs: number; serverTimeMs: number }>((resolve) => {
      r1.onMessage(NET_MESSAGES.PONG, (msg: { clientTimeMs: number; serverTimeMs: number }) =>
        resolve(msg)
      );
      r1.send(NET_MESSAGES.PING, { clientTimeMs: 123456 });
    });
    expect(pong.clientTimeMs).toBe(123456);
    expect(pong.serverTimeMs).toBeGreaterThan(0);

    await r1.leave(true);
    await r2.leave(true);
    await wait(150);
  }, 15000);

  it("supports unexpected disconnect reconnection with preserved identity", async () => {
    const c1 = new ColyseusClient(wsUrl);
    const r1 = await c1.joinOrCreate("arena", {
      displayName: "RECONNECT-ME",
      vehicleId: "bruiser"
    });
    const c2 = new ColyseusClient(wsUrl);
    const r2 = await c2.joinOrCreate("arena", {
      displayName: "OBSERVER",
      vehicleId: "viper"
    });

    const originalSessionId = r1.sessionId;
    const token = r1.reconnectionToken;
    await wait(180);

    // Simulate non-consented network drop (4000 is Colyseus CONSENTED code; use 4001 / drop)
    const rawConn = (r1 as unknown as { connection: { close: (code?: number) => void } }).connection;
    rawConn.close(4001);
    await wait(220);

    // Reconnect using Colyseus reconnectionToken
    const c1Retry = new ColyseusClient(wsUrl);
    const r1Resumed = await c1Retry.reconnect(token);
    expect(r1Resumed.sessionId).toBe(originalSessionId);

    await wait(200);
    const obsState = r2.state as { players: Map<string, { connected: boolean }> };
    expect(obsState.players.get(originalSessionId)?.connected).toBe(true);

    await r1Resumed.leave(true);
    await r2.leave(true);
    await wait(150);
  }, 15000);
});
