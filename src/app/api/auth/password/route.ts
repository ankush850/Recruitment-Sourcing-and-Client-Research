import { db } from "@/lib/db";
import { buildSessionCookie, createSessionToken, hashPassword, validNewPassword, verifyPassword } from "@/lib/auth";
import { ApiError, handle, json, readJson, requireAuth, str } from "@/lib/api";

/** Change password — basic user account management for Community Edition. */
export async function PUT(req: Request) {
  return handle(async () => {
    const session = await requireAuth(req);
    const body = await readJson<{ currentPassword?: string; newPassword?: string }>(req);
    const current = str(body.currentPassword);
    const next = str(body.newPassword);
    if (!current || !next) throw new ApiError(400, "Current and new password are required");
    if (!validNewPassword(next)) {
      throw new ApiError(400, "Use at least 12 characters and at most 72 UTF-8 bytes");
    }

    const user = await db.user.findUnique({ where: { id: session.id } });
    if (!user || !(await verifyPassword(current, user.password))) {
      throw new ApiError(400, "Current password is incorrect");
    }
    const password = await hashPassword(next);
    const updated = await db.user.updateMany({
      where: { id: session.id, password: user.password },
      data: { password },
    });
    if (!updated.count) throw new ApiError(409, "Password changed concurrently. Sign in again.");
    const response = json({ ok: true });
    response.headers.append("Set-Cookie", buildSessionCookie(await createSessionToken(session.id, password)));
    return response;
  });
}
