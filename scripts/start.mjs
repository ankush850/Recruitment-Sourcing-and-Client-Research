import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");
process.env.NODE_ENV = "production";
const secret = process.env.JWT_SECRET;
if (!secret || Buffer.byteLength(secret) < 32 || secret === "rscr-dev-secret-change-me-in-production") {
  console.error("Set a unique random JWT_SECRET of at least 32 bytes.");
  process.exit(1);
}
if (process.env.REGISTRATION_TOKEN && Buffer.byteLength(process.env.REGISTRATION_TOKEN) < 32) {
  console.error("Set a random REGISTRATION_TOKEN of at least 32 bytes or leave it empty.");
  process.exit(1);
}
if (process.env.RSCR_PUBLIC_ORIGIN) {
  const origin = URL.parse(process.env.RSCR_PUBLIC_ORIGIN);
  if (!origin || origin.protocol !== "https:" || origin.origin !== process.env.RSCR_PUBLIC_ORIGIN ||
      process.env.COOKIE_SECURE !== "true") {
    console.error("Set RSCR_PUBLIC_ORIGIN to a bare HTTPS origin and enable COOKIE_SECURE.");
    process.exit(1);
  }
}
if (process.argv.includes("--check")) process.exit(0);

process.env.UPLOAD_DIR = resolve(process.env.UPLOAD_DIR || "uploads");
if (process.env.SESSION_STATE_DIR) process.env.SESSION_STATE_DIR = resolve(process.env.SESSION_STATE_DIR);
const database = process.env.DATABASE_URL;
if (database?.startsWith("file:")) {
  const location = database.slice(5);
  if (!isAbsolute(location)) {
    process.env.DATABASE_URL = "file:" + resolve("prisma", location).replaceAll("\\", "/");
  }
}
await import(existsSync(".next/standalone/server.js") ? "../.next/standalone/server.js" : "../server.js");
