import { buildSessionCookie, revokeRequestSession } from "@/lib/auth";
import { handle, json, requireTrustedRequest } from "@/lib/api";

export async function POST(req: Request) {
  return handle(async () => {
    requireTrustedRequest(req);
    await revokeRequestSession(req);
    const res = json({ ok: true });
    res.headers.append("Set-Cookie", buildSessionCookie("", 0));
    return res;
  });
}
