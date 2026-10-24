import { buildSessionCookie } from "@/lib/auth";
import { handle, json } from "@/lib/api";

export async function POST() {
  return handle(async () => {
    const res = json({ ok: true });
    res.headers.append("Set-Cookie", buildSessionCookie("", 0));
    return res;
  });
}
