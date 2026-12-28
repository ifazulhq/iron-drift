import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyGoogleIdToken } from "../../apps/server/src/auth/googleAuth.js";
import {
  generatePublicPlayerId,
  normalizeDisplayName,
  normalizePlayerIdQuery
} from "../../apps/server/src/auth/sessionCrypto.js";
import { PresenceTracker } from "../../apps/server/src/presence/presenceTracker.js";

function signTestJwt(
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = "test-kid-1"
): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid })).toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const sig = crypto.sign("RSA-SHA256", signingInput, privateKey).toString("base64url");
  return `${headerB64}.${payloadB64}.${sig}`;
}

describe("Phase 3 & 4 — Google Auth, Player IDs & Live Presence", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const testJwk = {
    ...(publicKey.export({ format: "jwk" }) as crypto.JsonWebKey),
    kid: "test-kid-1",
    alg: "RS256"
  };
  const nowMs = Date.UTC(2026, 11, 29, 0, 0, 0);
  const nowSec = Math.floor(nowMs / 1000);
  const clientId = "123456-test.apps.googleusercontent.com";

  it("cryptographically verifies valid RS256 Google ID tokens", async () => {
    const token = signTestJwt(
      {
        iss: "https://accounts.google.com",
        aud: clientId,
        sub: "google-sub-999000111",
        email: "Driver@Example.com",
        email_verified: true,
        name: "Apex Racer",
        picture: "https://lh3.googleusercontent.com/avatar.png",
        iat: nowSec - 10,
        exp: nowSec + 3600
      },
      privateKey
    );

    const res = await verifyGoogleIdToken(token, {
      expectedClientId: clientId,
      nowMs,
      getJwkByKid: async (kid) => (kid === testJwk.kid ? testJwk : null)
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.identity.sub).toBe("google-sub-999000111");
      expect(res.identity.email).toBe("driver@example.com");
      expect(res.identity.picture).toBe("https://lh3.googleusercontent.com/avatar.png");
    }
  });

  it("rejects mismatched audience, expired tokens, unverified emails, and tampered payloads", async () => {
    const wrongAud = signTestJwt(
      { iss: "https://accounts.google.com", aud: "evil-app", sub: "12345", email: "a@b.com", email_verified: true, exp: nowSec + 600 },
      privateKey
    );
    expect((await verifyGoogleIdToken(wrongAud, { expectedClientId: clientId, nowMs, getJwkByKid: async () => testJwk })).ok).toBe(false);

    const expired = signTestJwt(
      { iss: "https://accounts.google.com", aud: clientId, sub: "12345", email: "a@b.com", email_verified: true, exp: nowSec - 900 },
      privateKey
    );
    expect((await verifyGoogleIdToken(expired, { expectedClientId: clientId, nowMs, getJwkByKid: async () => testJwk })).ok).toBe(false);

    const unverified = signTestJwt(
      { iss: "https://accounts.google.com", aud: clientId, sub: "12345", email: "a@b.com", email_verified: false, exp: nowSec + 600 },
      privateKey
    );
    expect((await verifyGoogleIdToken(unverified, { expectedClientId: clientId, nowMs, getJwkByKid: async () => testJwk })).ok).toBe(false);

    const valid = signTestJwt(
      { iss: "https://accounts.google.com", aud: clientId, sub: "12345", email: "a@b.com", email_verified: true, exp: nowSec + 600 },
      privateKey
    );
    const [h, , s] = valid.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ iss: "https://accounts.google.com", aud: clientId, sub: "admin", email: "admin@b.com", email_verified: true, exp: nowSec + 600 })
    ).toString("base64url");
    expect((await verifyGoogleIdToken(`${h}.${tamperedPayload}.${s}`, { expectedClientId: clientId, nowMs, getJwkByKid: async () => testJwk })).ok).toBe(false);
  });

  it("generates and normalizes friendly Player IDs and usernames", () => {
    const pid = generatePublicPlayerId();
    expect(pid).toMatch(/^ID-\d{6}$/);
    expect(normalizePlayerIdQuery("id-482913")).toBe("ID-482913");
    expect(normalizePlayerIdQuery("482913")).toBe("ID-482913");
    expect(normalizePlayerIdQuery("viper")).toBeNull();
    expect(normalizeDisplayName("  Iron   Racer ")).toBe("iron racer");
  });

  it("handles instant markOffline while keeping active room players online", () => {
    const tracker = new PresenceTracker();
    tracker.heartbeat("p1", "menu");
    expect(tracker.getStatus("p1").online).toBe(true);
    tracker.markOffline("p1");
    expect(tracker.getStatus("p1").online).toBe(false);

    tracker.enterRoom("p2", "in_match");
    tracker.markOffline("p2");
    expect(tracker.getStatus("p2").online).toBe(true);
    expect(tracker.getStatus("p2").activity).toBe("in_match");
    tracker.leaveRoom("p2");
    tracker.markOffline("p2");
    expect(tracker.getStatus("p2").online).toBe(false);
  });
});
