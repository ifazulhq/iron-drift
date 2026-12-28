import { describe, expect, it } from "vitest";
import {
  KILL_FEED_MAX_VISIBLE,
  KILL_FEED_TTL_MS,
  MatchLifecycleController,
  assignBalancedTeam,
  buildMatchResults,
  canTransitionMatchPhase,
  generateRoomCode,
  pruneKillFeed,
  sanitizeChatText,
  type MatchParticipantSummary
} from "../../packages/shared/src/index.js";

function p(overrides: Partial<MatchParticipantSummary> & { sessionId: string }): MatchParticipantSummary {
  return {
    displayName: overrides.sessionId.toUpperCase(),
    vehicleId: "bruiser",
    team: "none",
    score: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    damageDealt: 0,
    alive: true,
    hp: 100,
    ...overrides
  };
}

describe("Phase 5 — Match Lifecycle & Game Modes", () => {
  it("enforces valid match state transitions and rejects illegal jumps", () => {
    expect(canTransitionMatchPhase("WAITING", "COUNTDOWN")).toBe(true);
    expect(canTransitionMatchPhase("COUNTDOWN", "ACTIVE")).toBe(true);
    expect(canTransitionMatchPhase("ACTIVE", "OVERTIME")).toBe(true);
    expect(canTransitionMatchPhase("ACTIVE", "RESULTS")).toBe(true);
    expect(canTransitionMatchPhase("OVERTIME", "RESULTS")).toBe(true);
    expect(canTransitionMatchPhase("RESULTS", "WAITING")).toBe(true);

    // Illegal transitions must be rejected
    expect(canTransitionMatchPhase("WAITING", "ACTIVE")).toBe(false);
    expect(canTransitionMatchPhase("WAITING", "RESULTS")).toBe(false);
    expect(canTransitionMatchPhase("COUNTDOWN", "OVERTIME")).toBe(false);
    expect(canTransitionMatchPhase("RESULTS", "ACTIVE")).toBe(false);
    expect(canTransitionMatchPhase("DISPOSED", "WAITING")).toBe(false);
  });

  it("runs 10s countdown, 180s active timer, and ends FFA cleanly when untied", () => {
    const mc = new MatchLifecycleController("ffa");
    const players = [
      p({ sessionId: "a", score: 300, kills: 3 }),
      p({ sessionId: "b", score: 100, kills: 1 })
    ];

    expect(mc.phase).toBe("WAITING");
    expect(mc.respawnsAllowed).toBe(false);
    expect(mc.transitionTo("ACTIVE")).toBe(false); // must pass through COUNTDOWN

    expect(mc.transitionTo("COUNTDOWN")).toBe(true);
    expect(mc.timeRemaining).toBe(10);
    expect(mc.movementEnabled).toBe(false);

    const startEvt = mc.step(10, players);
    expect(startEvt.transitioned).toBe(true);
    expect(startEvt.to).toBe("ACTIVE");
    expect(mc.timeRemaining).toBe(180);
    expect(mc.respawnsAllowed).toBe(true);

    const endEvt = mc.step(180, players);
    expect(endEvt.transitioned).toBe(true);
    expect(endEvt.to).toBe("RESULTS");
    expect(endEvt.results?.winnerId).toBe("a");
    expect(endEvt.results?.endedInOvertime).toBe(false);
  });

  it("enters 30s no-respawn overtime on FFA tie and ends immediately when broken", () => {
    const mc = new MatchLifecycleController("ffa");
    const players = [
      p({ sessionId: "a", score: 200, kills: 2 }),
      p({ sessionId: "b", score: 200, kills: 2 })
    ];

    mc.transitionTo("COUNTDOWN");
    mc.step(10, players);
    const otEvt = mc.step(180, players);
    expect(otEvt.transitioned).toBe(true);
    expect(otEvt.to).toBe("OVERTIME");
    expect(mc.timeRemaining).toBe(30);
    expect(mc.respawnsAllowed).toBe(false); // NO respawns in overtime

    // Break tie mid-overtime -> immediately transitions to RESULTS
    const updated = [
      p({ sessionId: "a", score: 300, kills: 3 }),
      p({ sessionId: "b", score: 200, kills: 2, alive: false, hp: 0 })
    ];
    const done = mc.step(2, updated);
    expect(done.transitioned).toBe(true);
    expect(done.to).toBe("RESULTS");
    expect(done.results?.winnerId).toBe("a");
    expect(done.results?.endedInOvertime).toBe(true);
  });

  it("assigns balanced 3v3 TDM teams and resolves team scores & tie-breakers", () => {
    const teams: ("alpha" | "bravo" | "none")[] = [];
    for (let i = 0; i < 6; i++) {
      teams.push(assignBalancedTeam("tdm", teams));
    }
    expect(teams.filter((t) => t === "alpha").length).toBe(3);
    expect(teams.filter((t) => t === "bravo").length).toBe(3);
    expect(assignBalancedTeam("ffa", teams)).toBe("none");

    const roster = [
      p({ sessionId: "a1", team: "alpha", score: 100, kills: 1, damageDealt: 120 }),
      p({ sessionId: "a2", team: "alpha", score: 100, kills: 1, damageDealt: 150 }),
      p({ sessionId: "b1", team: "bravo", score: 200, kills: 2, damageDealt: 200 })
    ];
    // Equal total score (200 vs 200) & kills (2 vs 2) -> total damage wins (270 > 200 -> alpha!)
    const res = buildMatchResults("tdm", roster, true, 210);
    expect(res.teamAlphaScore).toBe(200);
    expect(res.teamBravoScore).toBe(200);
    expect(res.winnerTeam).toBe("alpha");
    expect(res.winnerName).toBe("TEAM ALPHA");
  });

  it("prunes kill feed to max 3 visible entries and 4-second TTL", () => {
    const now = 10000;
    const entries = [
      { id: 1, killerName: "A", victimName: "B", assistNames: [], source: "ram", createdAtMs: now - KILL_FEED_TTL_MS - 10 },
      { id: 2, killerName: "A", victimName: "C", assistNames: [], source: "ram", createdAtMs: now - 3000 },
      { id: 3, killerName: "A", victimName: "D", assistNames: ["E"], source: "emp", createdAtMs: now - 2000 },
      { id: 4, killerName: "B", victimName: "A", assistNames: [], source: "autocannon", createdAtMs: now - 1000 },
      { id: 5, killerName: "C", victimName: "E", assistNames: [], source: "homing_rocket", createdAtMs: now - 500 }
    ];
    const pruned = pruneKillFeed(entries, now);
    expect(pruned.length).toBe(KILL_FEED_MAX_VISIBLE);
    expect(pruned.map((e) => e.id)).toEqual([3, 4, 5]);
  });

  it("generates unambiguous 6-character private room codes", () => {
    const code = generateRoomCode(6);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it("sanitizes live match chat text by stripping control chars and capping length", () => {
    expect(sanitizeChatText("  gg\u0007   wp\u200B!  ")).toBe("gg wp!");
    expect(sanitizeChatText("x".repeat(220)).length).toBe(140);
    expect(sanitizeChatText("\n\t   ")).toBe("");
  });
});
