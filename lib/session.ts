import type { Role } from "@/types";

export const SESSION_COOKIE = "ia_session";
/** How long a sign-in lasts, in seconds (7 days). */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function getKey(): Promise<CryptoKey> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/** Signs `userId.role.expiry` (expiry in Unix seconds), so a token stops working even if the cookie is copied elsewhere. */
export async function signSession(userId: number, role: Role): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `${userId}.${role}.${expires}`;
  const sig = await crypto.subtle.sign("HMAC", await getKey(), new TextEncoder().encode(payload));
  return `${payload}.${toHex(sig)}`;
}

/**
 * Returns the user id + role encoded in the token, or null if missing, tampered or expired. This doesn't prove the
 * account still exists or is active: middleware checks that in the database on every API request.
 */
export async function verifySession(token: string): Promise<{ userId: number; role: Role } | null> {
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [idPart, rolePart, expiresPart, sigPart] = parts;
  if (!/^[0-9a-f]{64}$/.test(sigPart)) return null;
  const sig = Uint8Array.from(sigPart.match(/../g)!, (h) => parseInt(h, 16));
  const payload = `${idPart}.${rolePart}.${expiresPart}`;
  const valid = await crypto.subtle.verify("HMAC", await getKey(), sig, new TextEncoder().encode(payload));
  if (!valid || Number(expiresPart) <= Date.now() / 1000) return null;
  return { userId: Number(idPart), role: rolePart as Role };
}
