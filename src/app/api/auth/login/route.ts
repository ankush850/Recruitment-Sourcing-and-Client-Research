import { db } from "@/lib/db";
import { buildSessionCookie, createSessionToken, verifyPassword } from "@/lib/auth";
import { ApiError, handle, json, readJson, str } from "@/lib/api";

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson<{ email?: string; password?: string }>(req);
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password);
    if (!email || !password) throw new ApiError(400, "Email and password are required");
    if (password.length > 128) throw new ApiError(401, "Invalid email or password");
    if (process.env.NODE_ENV === "production" && email === "admin@rscr.app" && password === "admin123") {
      throw new ApiError(401, "Invalid email or password");
    }

    const user = await db.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(password, user.password))) {
      throw new ApiError(401, "Invalid email or password");
    }

    const token = await createSessionToken(user.id, user.password);
    const res = json({ id: user.id, name: user.name, email: user.email });
    res.headers.append("Set-Cookie", buildSessionCookie(token));
    return res;
  });
}
