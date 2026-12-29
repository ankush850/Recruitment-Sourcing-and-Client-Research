// RSCR — Authentication (JWT session cookie + bcrypt password hashing)
// Kept intentionally simple for the Community Edition.
// Future commercial versions (SSO/SAML/SCIM) can replace this module behind the same interface.

import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { createHmac } from "node:crypto";
import { db } from "@/lib/db";
import { closeSession, openSession, sessionActive } from "@/lib/session-state";
export { accountEnabled } from "@/lib/session-state";

const COOKIE_NAME = "rscr_session";
const SESSION_DAYS = 7;
const DEFAULT_DEV_SECRET = "rscr-dev-secret-change-me-in-production";

function secretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET || DEFAULT_DEV_SECRET;
  if (process.env.NODE_ENV === "production" &&
      (Buffer.byteLength(secret) < 32 || secret === DEFAULT_DEV_SECRET)) {
    throw new Error("Set a unique random JWT_SECRET of at least 32 bytes");
  }
  return new TextEncoder().encode(secret);
}

function credentialTag(passwordHash: string) {
  return createHmac("sha256", secretKey()).update("rscr-session:").update(passwordHash).digest("base64url");
}

export function validNewPassword(password: string) {
  return password.length >= 12 && Buffer.byteLength(password) <= 72;
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId: string, passwordHash: string): Promise<string> {
  const id = await openSession(userId);
  if (!id) throw new Error("Account disabled");
  return new SignJWT({ sub: userId, credential: credentialTag(passwordHash) })
    .setJti(id)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function getSessionUserFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub || !await sessionActive(payload.sub, payload.jti)) return null;
    const user = await db.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, password: true },
    });
    if (!user || payload.credential !== credentialTag(user.password)) return null;
    return { id: user.id, name: user.name, email: user.email };
  } catch {
    return null;
  }
}

/** Read the session from a NextRequest cookie jar (API routes). */
function readSessionCookie(req: Request): string | undefined {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_NAME}=`));
  try {
    return match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : undefined;
  } catch {
    return undefined;
  }
}

export async function getAuthUser(req: Request): Promise<SessionUser | null> {
  return getSessionUserFromToken(readSessionCookie(req));
}

export async function revokeRequestSession(req: Request) {
  const token = readSessionCookie(req);
  if (!token) return;
  const verified = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] }).catch(() => null);
  if (verified?.payload.sub) await closeSession(verified.payload.sub, verified.payload.jti);
}

export const SESSION_COOKIE = {
  name: COOKIE_NAME,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  },
};

/** Build a Set-Cookie header value for setting or clearing the session cookie. */
export function buildSessionCookie(token: string, maxAge = SESSION_COOKIE.options.maxAge): string {
  const parts = [
    `${SESSION_COOKIE.name}=${encodeURIComponent(token)}`,
    `Path=${SESSION_COOKIE.options.path}`,
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (SESSION_COOKIE.options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
