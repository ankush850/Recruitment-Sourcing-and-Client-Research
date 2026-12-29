import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { buildSessionCookie, createSessionToken, hashPassword, validNewPassword } from "@/lib/auth";
import { ApiError, handle, json, readJson, str } from "@/lib/api";
import { limitRequests } from "@/lib/request-limits";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(req: Request) {
  return handle(async () => {
    limitRequests("register", 30);
    const body = await readJson<{ name?: string; email?: string; password?: string; token?: string }>(req);
    const name = str(body.name).trim();
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password);

    if (!name || name.length < 2 || name.length > 100) {
      throw new ApiError(400, "Please enter your full name (2–100 characters)");
    }
    if (!email || !EMAIL_RE.test(email) || email.length > 254) {
      throw new ApiError(400, "Please enter a valid email address");
    }
    if (!validNewPassword(password)) {
      throw new ApiError(400, "Use at least 12 characters and at most 72 UTF-8 bytes");
    }

    const configuredToken = process.env.REGISTRATION_TOKEN;
    if (process.env.NODE_ENV === "production" && configuredToken && Buffer.byteLength(configuredToken) < 32) {
      throw new ApiError(503, "Workspace registration is misconfigured");
    }
    if (configuredToken && !timingSafeEqual(digest(configuredToken), digest(str(body.token)))) {
      throw new ApiError(403, "A valid registration token is required");
    }
    if (!configuredToken && (process.env.NODE_ENV === "production" || await db.user.count() > 0)) {
      throw new ApiError(403, "Registration is disabled. Contact the workspace operator.");
    }

    const passwordHash = await hashPassword(password);
    let user;
    try {
      user = await db.$transaction(async (tx) => {
        if (!configuredToken && await tx.user.count() > 0) {
          throw new ApiError(403, "Workspace setup has already been completed");
        }
        return tx.user.create({
          data: { name, email, password: passwordHash },
          select: { id: true, name: true, email: true },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2002", "P2034", "P1008"].includes(error.code)) {
        throw new ApiError(409, "Registration conflicted with another request. Sign in or retry.");
      }
      throw error;
    }

    const token = await createSessionToken(user.id, passwordHash);
    const res = json(user);
    res.headers.append("Set-Cookie", buildSessionCookie(token));
    return res;
  });
}
