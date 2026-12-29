// RSCR — Instance status (public, non-sensitive)
// Lets the UI detect a fresh deployment with zero accounts and offer
// first-run setup ("create your admin account") instead of a bare sign-in wall.

import { db } from "@/lib/db";
import { handle, json } from "@/lib/api";

export async function GET() {
  return handle(async () => {
    const firstRun = await db.user.count() === 0;
    const tokenRequired = Boolean(process.env.REGISTRATION_TOKEN);
    return json({
      firstRun,
      tokenRequired,
      registrationEnabled: tokenRequired || (firstRun && process.env.NODE_ENV !== "production"),
    });
  });
}
