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
if (process.argv.includes("--check")) process.exit(0);

const uploads = process.env.UPLOAD_DIR;
if (uploads) process.env.UPLOAD_DIR = resolve(uploads);
const database = process.env.DATABASE_URL;
if (database?.startsWith("file:")) {
  const location = database.slice(5);
  if (!isAbsolute(location)) {
    process.env.DATABASE_URL = "file:" + resolve("prisma", location).replaceAll("\\", "/");
  }
}
await import(existsSync(".next/standalone/server.js") ? "../.next/standalone/server.js" : "../server.js");
