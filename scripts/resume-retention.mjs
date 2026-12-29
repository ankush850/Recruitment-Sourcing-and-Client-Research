import { PrismaClient } from "@prisma/client";
import { existsSync } from "node:fs";
import { lstat, mkdir, mkdtemp, readdir, rename } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DAY = 24 * 60 * 60 * 1000;
const MANAGED_NAME = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}-[a-zA-Z0-9._-]+$/;

export async function reviewResumeRetention(db, uploadRoot, { apply = false, now = Date.now() } = {}) {
  const directory = join(uploadRoot, "resumes");
  const stats = await lstat(directory).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!stats) return { eligible: 0, moved: 0 };
  if (!stats.isDirectory() || stats.isSymbolicLink()) throw new Error("Invalid résumé directory");

  const candidates = await db.candidate.findMany({ where: { resume: { not: "" } }, select: { resume: true } });
  // Treat keys case-insensitively so Windows case aliases remain protected.
  const attached = new Set(candidates.map(({ resume }) => resume.toLowerCase()));
  const entries = await readdir(directory, { withFileTypes: true });
  let target;
  let eligible = 0;
  let moved = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !MANAGED_NAME.test(entry.name)) continue;
    if (attached.has(`resumes/${entry.name.toLowerCase()}`)) continue;
    const path = join(directory, entry.name);
    const file = await lstat(path);
    if (!file.isFile() || file.mtimeMs > now - DAY) continue;
    eligible++;
    if (!apply) continue;
    if (!target) {
      const quarantine = join(uploadRoot, "quarantine");
      await mkdir(quarantine, { recursive: true, mode: 0o700 });
      const quarantineStats = await lstat(quarantine);
      if (!quarantineStats.isDirectory() || quarantineStats.isSymbolicLink()) {
        throw new Error("Invalid quarantine directory");
      }
      target = await mkdtemp(join(quarantine, "resumes-"));
    }
    await rename(path, join(target, entry.name));
    moved++;
  }
  return { eligible, moved, ...(target && { target }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || !args.includes("--apply") || !args.includes("--app-stopped"))) {
    console.error("Use no flags for a preview. To move files, stop all app instances and use --apply --app-stopped.");
    process.exit(1);
  }
  const db = new PrismaClient();
  try {
    const result = await reviewResumeRetention(db, resolve(process.env.UPLOAD_DIR || "uploads"), {
      apply: args.length > 0,
    });
    console.log(JSON.stringify(result));
  } finally {
    await db.$disconnect();
  }
}
