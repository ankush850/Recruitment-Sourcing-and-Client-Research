import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { join } from "node:path";

const dir = await mkdtemp(join(process.cwd(), "node_modules", "rscr-browser-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
process.on("SIGTERM", () => process.exit());
process.on("SIGINT", () => process.exit());
const file = join(dir, "browser.db");
await writeFile(file, "");
const env = {
  DATABASE_URL: "file:" + file.replaceAll("\\", "/"),
  UPLOAD_DIR: join(dir, "uploads"),
  JWT_SECRET: "browser-test-only-disposable-signing-secret",
  REGISTRATION_TOKEN: "browser-test-only-registration-token",
  SEED_DEMO_DATA: "false",
  COOKIE_SECURE: "false",
  HOSTNAME: "127.0.0.1",
  PORT: "34881",
};
Object.assign(process.env, env);
const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { stdio: "inherit" });
if (result.status !== 0) process.exit(result.status ?? 1);
await import("../../scripts/start.mjs");
