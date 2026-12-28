import crypto from "node:crypto";

export interface VerifiedGoogleIdentity {
  readonly sub: string;
  readonly email: string;
  readonly name: string | null;
  readonly picture: string | null;
}

interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
}

interface GoogleJwksCache {
  keys: GoogleJwk[];
  expiresAtMs: number;
}

const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const VALID_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
const CLOCK_SKEW_MS = 5 * 60 * 1000;

let cachedJwks: GoogleJwksCache | null = null;

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const raw = Buffer.from(segment, "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as T) : null;
  } catch {
    return null;
  }
}

async function fetchGoogleJwkByKid(kid: string, nowMs: number): Promise<GoogleJwk | null> {
  if (!cachedJwks || nowMs >= cachedJwks.expiresAtMs) {
    const res = await fetch(GOOGLE_JWKS_URL, { method: "GET" });
    if (!res.ok) return null;
    const body = (await res.json()) as { keys?: GoogleJwk[] };
    const cc = res.headers.get("cache-control") ?? "";
    const maxAgeMatch = /max-age=(\d+)/i.exec(cc);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Number.parseInt(maxAgeMatch[1] ?? "3600", 10)) : 3600;
    cachedJwks = {
      keys: Array.isArray(body.keys) ? body.keys : [],
      expiresAtMs: nowMs + maxAgeSec * 1000
    };
  }
  return cachedJwks.keys.find((k) => k.kid === kid) ?? null;
}

export interface VerifyGoogleTokenDeps {
  readonly expectedClientId: string;
  readonly nowMs?: number;
  readonly getJwkByKid?: (kid: string, nowMs: number) => Promise<GoogleJwk | null>;
}

/**
 * Cryptographically verifies a Google Identity Services RS256 ID token
 * using Node's built-in `node:crypto` + Google's cached public JWKS.
 * Zero extra npm dependencies required.
 */
export async function verifyGoogleIdToken(
  idToken: string,
  deps: VerifyGoogleTokenDeps
): Promise<{ ok: true; identity: VerifiedGoogleIdentity } | { ok: false; error: string }> {
  const expectedAud = deps.expectedClientId.trim();
  if (!expectedAud) {
    return { ok: false, error: "Google Sign-In is not configured on this server." };
  }
  if (typeof idToken !== "string" || idToken.length < 40) {
    return { ok: false, error: "Missing or malformed Google credential." };
  }

  const parts = idToken.split(".");
  if (parts.length !== 3) {
    return { ok: false, error: "Invalid JWT format." };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) {
    return { ok: false, error: "Incomplete JWT segments." };
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return { ok: false, error: "Unsupported Google token algorithm or missing key ID." };
  }

  const payload = decodeBase64UrlJson<{
    iss?: string;
    aud?: string | string[];
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    exp?: number;
    iat?: number;
  }>(payloadB64);
  if (!payload) {
    return { ok: false, error: "Unable to parse Google token payload." };
  }

  const nowMs = deps.nowMs ?? Date.now();
  if (!payload.iss || !VALID_ISSUERS.has(payload.iss)) {
    return { ok: false, error: "Invalid Google token issuer." };
  }

  const audMatch = Array.isArray(payload.aud)
    ? payload.aud.includes(expectedAud)
    : payload.aud === expectedAud;
  if (!audMatch) {
    return { ok: false, error: "Google token audience mismatch." };
  }

  if (typeof payload.exp !== "number" || payload.exp * 1000 <= nowMs - CLOCK_SKEW_MS) {
    return { ok: false, error: "Google token has expired." };
  }
  if (typeof payload.iat === "number" && payload.iat * 1000 > nowMs + CLOCK_SKEW_MS) {
    return { ok: false, error: "Google token issued-at time is invalid." };
  }
  if (typeof payload.sub !== "string" || payload.sub.length < 4) {
    return { ok: false, error: "Google token missing subject identifier." };
  }
  if (typeof payload.email !== "string" || !payload.email.includes("@")) {
    return { ok: false, error: "Google token missing verified email." };
  }
  if (payload.email_verified === false) {
    return { ok: false, error: "Google email address is not verified." };
  }

  const getKey = deps.getJwkByKid ?? fetchGoogleJwkByKid;
  const jwk = await getKey(header.kid, nowMs);
  if (!jwk) {
    return { ok: false, error: "Unable to locate Google signing key." };
  }

  let verified = false;
  try {
    const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
    const signature = Buffer.from(sigB64, "base64url");
    verified = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
  } catch {
    return { ok: false, error: "Google signature verification failed." };
  }

  if (!verified) {
    return { ok: false, error: "Invalid Google token signature." };
  }

  const picture =
    typeof payload.picture === "string" && payload.picture.startsWith("https://")
      ? payload.picture.slice(0, 512)
      : null;

  return {
    ok: true,
    identity: {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      name: typeof payload.name === "string" ? payload.name.slice(0, 64) : null,
      picture
    }
  };
}
