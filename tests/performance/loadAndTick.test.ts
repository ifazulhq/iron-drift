import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import type { Client as ColyseusClientType, Room } from "../../apps/web/node_modules/colyseus.js/build/cjs/index.js";
import {
  NET_MESSAGES,
  createEmptyInput,
  createSimulationScratch,
  createVehicleState,
  getVehicleConfig,
  resolveFoundryCollisions,
  stepVehicleSimulation
} from "../../packages/shared/src/index.js";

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

describe("Phase 12 — Performance Profiling, Security Headers & Multi-Room Load Test", () => {
  const testPort = 2701;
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

  it("simulates 10,000 fixed-timestep updates across 6 vehicles well within 30 Hz tick budget", () => {
    const scratch = createSimulationScratch();
    const input = createEmptyInput();
    input.throttle = 1;
    input.steer = 0.45;
    input.drift = true;
    input.boost = true;

    const vehicles = [
      createVehicleState("v1", getVehicleConfig("viper"), 10, 0, 10, 0),
      createVehicleState("v2", getVehicleConfig("bruiser"), -10, 0, 10, 0.5),
      createVehicleState("v3", getVehicleConfig("titan"), 10, 0, -10, 1),
      createVehicleState("v4", getVehicleConfig("raptor"), -10, 0, -10, 1.5),
      createVehicleState("v5", getVehicleConfig("phantom"), 20, 0, 0, 2),
      createVehicleState("v6", getVehicleConfig("havoc"), -20, 0, 0, 2.5)
    ];
    const cfgs = vehicles.map((v) => getVehicleConfig(v.vehicleId));

    const start = performance.now();
    for (let tick = 0; tick < 10_000; tick++) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i]!;
        const c = cfgs[i]!;
        stepVehicleSimulation(v, input, c, 1 / 30, scratch);
        resolveFoundryCollisions(v, c.dimensions.collisionRadius, tick / 30, 1 / 30);
      }
    }
    const elapsedMs = performance.now() - start;
    const avgMsPer6CarTick = elapsedMs / 10_000;

    // Must stay far below the 33.33 ms budget of a 30 Hz tick
    expect(avgMsPer6CarTick).toBeLessThan(2.0);
  });

  it("serves security headers and handles 3 concurrent 6-player rooms (18 live clients) with healthy tick metrics", async () => {
    const healthRes = await fetch(`${httpUrl}/health`);
    expect(healthRes.ok).toBe(true);
    expect(healthRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(healthRes.headers.get("x-frame-options")).toBe("DENY");
    expect(healthRes.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");

    const configs = [
      { mode: "ffa", arenaId: "foundry_pit" },
      { mode: "tdm", arenaId: "neon_district" },
      { mode: "chaos_rush", arenaId: "frostbite" }
    ];

    const allRooms: Room[] = [];
    for (const cfg of configs) {
      for (let i = 0; i < 6; i++) {
        const client = new ColyseusClient(wsUrl);
        const room = await client.joinOrCreate("arena", {
          displayName: `LOAD-${cfg.mode}-${i + 1}`,
          vehicleId: "viper",
          mode: cfg.mode,
          arenaId: cfg.arenaId,
          roomCode: ""
        });
        allRooms.push(room);
      }
    }

    await wait(500);

    // Fire active inputs from all 18 clients concurrently
    for (let seq = 1; seq <= 8; seq++) {
      for (const r of allRooms) {
        r.send(NET_MESSAGES.INPUT, {
          seq,
          throttle: 1,
          brake: 0,
          steer: 0.25,
          drift: seq % 2 === 0,
          boost: true,
          firePrimary: seq % 3 === 0
        });
      }
      await wait(40);
    }

    await wait(300);

    const metricsRes = await fetch(`${httpUrl}/api/metrics`);
    expect(metricsRes.ok).toBe(true);
    const metrics = (await metricsRes.json()) as {
      rooms: { activeRooms: number; totalPlayers: number };
      simTick: { samples: number; avgMs: number; p95Ms: number; maxMs: number };
      memoryMb: { rss: number; heapUsed: number };
    };

    expect(metrics.rooms.activeRooms).toBe(3);
    expect(metrics.rooms.totalPlayers).toBe(18);
    expect(metrics.simTick.samples).toBeGreaterThan(10);
    expect(metrics.simTick.avgMs).toBeLessThan(15);
    expect(metrics.simTick.p95Ms).toBeLessThan(25);
    expect(metrics.memoryMb.rss).toBeGreaterThan(0);

    for (const r of allRooms) await r.leave(true);
    await wait(250);
  }, 25000);
});
