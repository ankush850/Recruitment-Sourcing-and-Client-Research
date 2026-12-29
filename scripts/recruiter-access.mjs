import { PrismaClient } from "@prisma/client";
import { existsSync } from "node:fs";
import { setAccountEnabled } from "../src/lib/session-state.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const [action, address, ...extra] = process.argv.slice(2);
if (!["disable", "enable"].includes(action) || !address || extra.length) {
  console.error("Usage: node scripts/recruiter-access.mjs disable|enable email");
  process.exit(1);
}
const db = new PrismaClient();
try {
  const user = await db.user.findUnique({ where: { email: address.trim().toLowerCase() }, select: { id: true } });
  if (!user) {
    console.error("Account not found");
    process.exitCode = 1;
  } else {
    await setAccountEnabled(user.id, action === "enable");
    console.log("Account access updated and prior sessions revoked.");
  }
} finally {
  await db.$disconnect();
}
