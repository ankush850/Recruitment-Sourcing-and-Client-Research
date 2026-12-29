// RSCR — API route helpers (auth guard + JSON responses)

import { getAuthUser, type SessionUser } from "@/lib/auth";
import { Prisma } from "@prisma/client";

export class ApiError extends Error {
  constructor(public status: number, message: string, public headers?: HeadersInit) {
    super(message);
  }
}

/** Throws a 401 Response when the request has no valid session. */
export async function requireAuth(req: Request): Promise<SessionUser> {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) requireTrustedRequest(req);
  const user = await getAuthUser(req);
  if (!user) throw new ApiError(401, "Unauthorized");
  return user;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) {
      return Response.json({ error: err.message }, { status: err.status, headers: err.headers });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (["P2002", "P2003", "P2034"].includes(err.code)) {
        return Response.json({ error: "The record changed or already exists. Refresh and try again." }, { status: 409 });
      }
      if (err.code === "P2025") {
        return Response.json({ error: "The record was changed or removed. Refresh and try again." }, { status: 409 });
      }
    }
    console.error("[api]", err);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export function requireTrustedRequest(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  const configuredOrigin = process.env.RSCR_PUBLIC_ORIGIN;
  if (site === "cross-site" || site === "same-site" ||
      (origin && configuredOrigin && origin !== new URL(configuredOrigin).origin)) {
    throw new ApiError(403, "Cross-site requests are blocked");
  }
}

export async function readBoundedBody(req: Request, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(req.headers.get("content-length"));
  if (declared > limit) throw new ApiError(413, "Request body is too large");
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new ApiError(413, "Request body is too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  requireTrustedRequest(req);
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(await readBoundedBody(req, 256 * 1024)));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Invalid JSON body");
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Expected a JSON object");
  }
  return body as T;
}

export function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}
