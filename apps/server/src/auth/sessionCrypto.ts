import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "iron_drift_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

/**
 * Generates a cryptographically strong URL-safe raw session token.
 * Only its SHA-256 hash is ever stored in PostgreSQL.
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function timingSafeHashEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

export function generateGuestDisplayName(): string {
  const num = crypto.randomInt(1000, 9999);
  return `DRIFTER-${num}`;
}

/**
 * Generates a short human-readable unique Player ID (e.g. `ID-482913`)
 * so players can add friends easily without copying raw database CUIDs.
 */
export function generatePublicPlayerId(): string {
  const num = crypto.randomInt(100000, 999999);
  return `ID-${num}`;
}

export function normalizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizePlayerIdQuery(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase();
  if (/^ID-\d{6}$/.test(trimmed)) return trimmed;
  if (/^\d{6}$/.test(trimmed)) return `ID-${trimmed}`;
  return null;
}

export function sanitizeGuestName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.replace(/[^\w\s-]/g, "").trim().slice(0, 20);
  return clean.length >= 2 ? clean : null;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;

  const pairs = header.split(";");
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildSessionCookie(rawToken: string, isProduction: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    isProduction ? "SameSite=None" : "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookie(isProduction: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    isProduction ? "SameSite=None" : "SameSite=Lax",
    "Max-Age=0"
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
