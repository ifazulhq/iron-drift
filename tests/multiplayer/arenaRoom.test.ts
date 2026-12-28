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

describe("Phase 4 & 5 — Authoritative 6-Player ArenaRoom Multiplayer & Lifecycle", () => {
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

  it("supports 6 concurrent real clients in 3v3 TDM with balanced teams and rejects a 7th", async () => {
    const rooms: Room[] = [];
    const vehicles = ["viper", "bruiser", "titan", "viper", "bruiser", "titan"];

    for (let i = 0; i < 6; i++) {
      const client = new ColyseusClient(wsUrl);
      const room = await client.joinOrCreate("arena", {
        displayName: `TDM-${i + 1}`,
        vehicleId: vehicles[i],
        mode: "tdm",
        roomCode: ""
      });
      rooms.push(room);
    }

    await wait(300);
    const firstState = rooms[0]?.state as {
      phase: string;
      mode: string;
      players: Map<string, { team: string }>;
    };
    expect(firstState.mode).toBe("tdm");
    expect(firstState.players.size).toBe(6);
    // Full 6-player public lobby automatically starts 5s countdown
    expect(firstState.phase).toBe("COUNTDOWN");

    let alpha = 0;
    let bravo = 0;
    firstState.players.forEach((p) => {
      if (p.team === "alpha") alpha++;
      else if (p.team === "bravo") bravo++;
    });
    expect(alpha).toBe(3);
    expect(bravo).toBe(3);

    // 7th client cannot enter full room -> new room allocated
    const seventh = new ColyseusClient(wsUrl);
    const overflow = await seventh.joinOrCreate("arena", {
      displayName: "OVERFLOW",
      vehicleId: "viper",
      mode: "tdm",
      roomCode: ""
    });
    expect(overflow.roomId).not.toBe(rooms[0]?.roomId);
    await overflow.leave(true);

    for (const r of rooms) await r.leave(true);
    await wait(200);
  }, 15000);

  it("runs WAITING -> COUNTDOWN -> ACTIVE lifecycle, validates input, moves authoritatively, and responds to ping", async () => {
    const c1 = new ColyseusClient(wsUrl);
    const c2 = new ColyseusClient(wsUrl);
    const r1 = await c1.joinOrCreate("arena", {
      displayName: "DRIVER-A",
      vehicleId: "viper",
      mode: "ffa",
      roomCode: ""
    });
    const r2 = await c2.joinOrCreate("arena", {
      displayName: "DRIVER-B",
      vehicleId: "titan",
      mode: "ffa",
      roomCode: ""
    });
    r1.onMessage(NET_MESSAGES.PICKUP, () => undefined);
    r2.onMessage(NET_MESSAGES.PICKUP, () => undefined);

    await wait(200);
    const state1 = r1.state as {
      phase: string;
      matchTimeRemaining: number;
      players: Map<string, { x: number; z: number; lastAckSeq: number; ready: boolean }>;
      pickups: Map<string, { available: boolean }>;
    };
    expect(state1.phase).toBe("WAITING");
    expect(state1.pickups.size).toBe(8);

    // Both players mark ready -> triggers 5s COUNTDOWN
    r1.send(NET_MESSAGES.READY, { ready: true });
    r2.send(NET_MESSAGES.READY, { ready: true });
    await wait(200);
    expect(state1.phase).toBe("COUNTDOWN");

    // Wait for 10s countdown to transition into ACTIVE
    const deadline = Date.now() + 14000;
    while (state1.phase !== "ACTIVE" && Date.now() < deadline) {
      await wait(150);
    }
    expect(state1.phase).toBe("ACTIVE");
    expect(state1.matchTimeRemaining).toBeGreaterThan(170);

    const p1Before = state1.players.get(r1.sessionId);
    const startX = p1Before?.x ?? 0;
    const startZ = p1Before?.z ?? 0;

    // Poisoned NaN input rejected
    r1.send(NET_MESSAGES.INPUT, {
      seq: 1,
      throttle: Number.NaN,
      brake: 0,
      steer: 0,
      drift: false,
      boost: false,
      firePrimary: false
    });

    // Valid inputs advance movement & acks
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

    // Stale duplicate seq ignored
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
    expect(p1After?.lastAckSeq).toBe(15);
    expect(Math.hypot((p1After?.x ?? 0) - startX, (p1After?.z ?? 0) - startZ)).toBeGreaterThan(2.0);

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
  }, 26000);

  it("supports private room code creation and reconnect preserving identity", async () => {
    const hostClient = new ColyseusClient(wsUrl);
    const hostRoom = await hostClient.create("arena", {
      displayName: "HOST",
      vehicleId: "bruiser",
      mode: "ffa",
      isPrivate: true,
      roomCode: "IRON42"
    });
    await wait(180);

    const joinerClient = new ColyseusClient(wsUrl);
    const joinerRoom = await joinerClient.joinOrCreate("arena", {
      displayName: "FRIEND",
      vehicleId: "viper",
      mode: "ffa",
      isPrivate: true,
      roomCode: "IRON42"
    });
    expect(joinerRoom.roomId).toBe(hostRoom.roomId);

    const originalSessionId = hostRoom.sessionId;
    const token = hostRoom.reconnectionToken;
    await wait(150);

    const rawConn = (hostRoom as unknown as { connection: { close: (code?: number) => void } }).connection;
    rawConn.close(4001);
    await wait(220);

    const retryClient = new ColyseusClient(wsUrl);
    const resumed = await retryClient.reconnect(token);
    expect(resumed.sessionId).toBe(originalSessionId);

    await wait(200);
    const joinerState = joinerRoom.state as {
      isPrivate: boolean;
      roomCode: string;
      players: Map<string, { connected: boolean }>;
    };
    expect(joinerState.isPrivate).toBe(true);
    expect(joinerState.roomCode).toBe("IRON42");
    expect(joinerState.players.get(originalSessionId)?.connected).toBe(true);

    await resumed.leave(true);
    await joinerRoom.leave(true);
    await wait(150);
  }, 15000);

  it("supports ranked rooms, live /api/rooms listing, and read-only spectators blocked from authoritative inputs", async () => {
    const p1Client = new ColyseusClient(wsUrl);
    const p1Room = await p1Client.joinOrCreate("arena", {
      displayName: "RANKED-1",
      vehicleId: "viper",
      mode: "ffa",
      isRanked: true,
      roomCode: ""
    });
    await wait(180);

    // Ranked room refuses solo host start (requires >= 2 combatants)
    p1Room.send(NET_MESSAGES.START_MATCH, {});
    await wait(160);
    const rState = p1Room.state as {
      phase: string;
      isRanked: boolean;
      spectatorCount: number;
      players: Map<string, { displayName: string }>;
    };
    expect(rState.isRanked).toBe(true);
    expect(rState.phase).toBe("WAITING");

    // Live /api/rooms endpoint lists the public ranked room without exposing secrets
    const roomsRes = await fetch(`${httpUrl}/api/rooms`);
    expect(roomsRes.ok).toBe(true);
    const roomsJson = (await roomsRes.json()) as {
      rooms: Array<{ roomId: string; isRanked: boolean; playerCount: number }>;
    };
    const matchRoom = roomsJson.rooms.find((r) => r.roomId === p1Room.roomId);
    expect(matchRoom).toBeDefined();
    expect(matchRoom?.isRanked).toBe(true);
    expect(matchRoom?.playerCount).toBe(1);

    // Spectator joins via joinById: takes 0 combat slots and cannot spawn/start/move
    const specClient = new ColyseusClient(wsUrl);
    const specRoom = await specClient.joinById(p1Room.roomId, { spectator: true });
    await wait(180);
    expect(rState.spectatorCount).toBe(1);
    expect(rState.players.size).toBe(1);
    expect(rState.players.has(specRoom.sessionId)).toBe(false);

    specRoom.send(NET_MESSAGES.INPUT, {
      seq: 1,
      throttle: 1,
      brake: 0,
      steer: 0,
      drift: false,
      boost: true,
      firePrimary: true
    });
    specRoom.send(NET_MESSAGES.READY, { ready: true });
    specRoom.send(NET_MESSAGES.START_MATCH, {});
    await wait(160);
    expect(rState.players.has(specRoom.sessionId)).toBe(false);
    expect(rState.phase).toBe("WAITING");

    await specRoom.leave(true);
    await p1Room.leave(true);
    await wait(150);
  }, 15000);

  it("resolves private room codes via /api/rooms/by-code/:code across mismatched mode/arena without leaking private rooms", async () => {
    const hostClient = new ColyseusClient(wsUrl);
    const hostRoom = await hostClient.create("arena", {
      displayName: "HOST-DUST",
      vehicleId: "bruiser",
      mode: "tdm",
      arenaId: "dust_devil",
      isPrivate: true,
      roomCode: "DUST77"
    });
    await wait(200);

    // Private room and its code must NEVER appear in public /api/rooms
    const publicRes = await fetch(`${httpUrl}/api/rooms`);
    expect(publicRes.ok).toBe(true);
    const publicJson = (await publicRes.json()) as {
      rooms: Array<Record<string, unknown>>;
    };
    expect(publicJson.rooms.find((r) => r.roomId === hostRoom.roomId)).toBeUndefined();
    for (const room of publicJson.rooms) {
      expect(room.roomCode).toBeUndefined();
    }

    // Invalid & missing codes fail cleanly
    const badRes = await fetch(`${httpUrl}/api/rooms/by-code/X`);
    expect(badRes.status).toBe(400);
    const missRes = await fetch(`${httpUrl}/api/rooms/by-code/NOPE99`);
    expect(missRes.status).toBe(404);

    // Lookup returns exact host room metadata so joiner connects to dust_devil + tdm
    const lookupRes = await fetch(`${httpUrl}/api/rooms/by-code/dust77`);
    expect(lookupRes.ok).toBe(true);
    const lookupJson = (await lookupRes.json()) as {
      ok: boolean;
      room: { roomId: string; mode: string; arenaId: string; isPrivate: boolean };
    };
    expect(lookupJson.ok).toBe(true);
    expect(lookupJson.room.roomId).toBe(hostRoom.roomId);
    expect(lookupJson.room.mode).toBe("tdm");
    expect(lookupJson.room.arenaId).toBe("dust_devil");
    expect(lookupJson.room.isPrivate).toBe(true);

    const friendClient = new ColyseusClient(wsUrl);
    const friendRoom = await friendClient.joinById(lookupJson.room.roomId, {
      displayName: "FRIEND-JOIN",
      vehicleId: "viper",
      mode: lookupJson.room.mode,
      arenaId: lookupJson.room.arenaId,
      isPrivate: true,
      roomCode: "DUST77"
    });
    await wait(200);
    expect(friendRoom.roomId).toBe(hostRoom.roomId);

    const hostState = hostRoom.state as {
      mode: string;
      arenaId: string;
      players: Map<string, { displayName: string }>;
    };
    expect(hostState.mode).toBe("tdm");
    expect(hostState.arenaId).toBe("dust_devil");
    expect(hostState.players.size).toBe(2);

    await friendRoom.leave(true);
    await hostRoom.leave(true);
    await wait(150);
  }, 15000);

  it("auto-starts 10s countdown when private targetPlayers is reached and enforces ALL/TEAM live chat", async () => {
    const hostClient = new ColyseusClient(wsUrl);
    const hostRoom = await hostClient.create("arena", {
      displayName: "CHAT-A",
      vehicleId: "bruiser",
      mode: "tdm",
      arenaId: "foundry_pit",
      isPrivate: true,
      roomCode: "CHAT22",
      targetPlayers: 2
    });
    await wait(150);
    const hostState = hostRoom.state as { phase: string; targetPlayers: number; matchTimeRemaining: number };
    expect(hostState.phase).toBe("WAITING");
    expect(hostState.targetPlayers).toBe(2);

    const hostChats: Array<{ text: string; scope: string; senderName: string }> = [];
    const friendChats: Array<{ text: string; scope: string; senderName: string }> = [];
    hostRoom.onMessage(NET_MESSAGES.CHAT, (m: { text: string; scope: string; senderName: string }) => {
      hostChats.push(m);
    });

    const friendClient = new ColyseusClient(wsUrl);
    const friendRoom = await friendClient.joinById(hostRoom.roomId, {
      displayName: "CHAT-B",
      vehicleId: "viper",
      mode: "tdm",
      arenaId: "foundry_pit",
      isPrivate: true,
      roomCode: "CHAT22"
    });
    friendRoom.onMessage(NET_MESSAGES.CHAT, (m: { text: string; scope: string; senderName: string }) => {
      friendChats.push(m);
    });

    await wait(250);
    // Reached targetPlayers=2 -> automatically started 10s COUNTDOWN!
    expect(hostState.phase).toBe("COUNTDOWN");
    expect(hostState.matchTimeRemaining).toBeGreaterThan(7.5);
    expect(hostState.matchTimeRemaining).toBeLessThanOrEqual(10);

    // ALL chat reaches both players & strips control chars
    hostRoom.send(NET_MESSAGES.CHAT, { text: "hello\u0007 world", scope: "all" });
    await wait(150);
    expect(hostChats.some((m) => m.text === "hello world" && m.scope === "all")).toBe(true);
    expect(friendChats.some((m) => m.text === "hello world" && m.scope === "all")).toBe(true);

    // TEAM chat in TDM (2 players are alpha vs bravo) does NOT leak to opposing team
    friendRoom.send(NET_MESSAGES.CHAT, { text: "secret plan", scope: "team" });
    await wait(150);
    expect(friendChats.some((m) => m.text === "secret plan" && m.scope === "team")).toBe(true);
    expect(hostChats.some((m) => m.text === "secret plan")).toBe(false);

    await friendRoom.leave(true);
    await hostRoom.leave(true);
    await wait(150);
  }, 15000);
});
