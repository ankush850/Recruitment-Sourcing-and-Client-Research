import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, utimes, writeFile, mkdir, lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync, backup } from "node:sqlite";
import { reviewResumeRetention } from "../scripts/resume-retention.mjs";

const prisma = "node_modules/prisma/build/index.js";

test("deploys SQLite migrations, verifies a backup, and adopts only a matching legacy schema", async (t) => {
  const dir = await mkdtemp(join(process.cwd(), "node_modules", "rscr-migration-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await Promise.all(["fresh.db", "legacy.db", "drift.db"].map((name) => writeFile(join(dir, name), "")));
  function run(database, ...args) {
    return spawnSync(process.execPath, args, {
      env: { ...process.env, DATABASE_URL: "file:" + join(dir, database).replaceAll("\\", "/") },
      encoding: "utf8",
    });
  }
  function pass(result) {
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }

  pass(run("fresh.db", prisma, "migrate", "deploy"));
  pass(run("fresh.db", prisma, "migrate", "deploy"));
  const fresh = new DatabaseSync(join(dir, "fresh.db"));
  try {
    fresh.exec("INSERT INTO User VALUES ('example', 'Example', 'example@example.test', 'fixture', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)");
    await backup(fresh, join(dir, "restored.db"));
  } finally {
    fresh.close();
  }
  const restored = new DatabaseSync(join(dir, "restored.db"), { readOnly: true });
  try {
    assert.equal(restored.prepare("SELECT count(*) AS total FROM User").get().total, 1);
    assert.equal(restored.prepare("SELECT count(*) AS total FROM _prisma_migrations").get().total, 1);
  } finally {
    restored.close();
  }

  pass(run("legacy.db", prisma, "db", "push", "--skip-generate"));
  pass(run("legacy.db", "scripts/baseline.mjs"));
  pass(run("legacy.db", prisma, "migrate", "deploy"));
  pass(run("drift.db", prisma, "db", "push", "--skip-generate"));
  const drift = new DatabaseSync(join(dir, "drift.db"));
  try {
    drift.exec("ALTER TABLE User ADD COLUMN unexpected TEXT");
  } finally {
    drift.close();
  }
  assert.equal(run("drift.db", "scripts/baseline.mjs").status, 1);
});

test("retention previews and quarantines only old unattached managed files", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rscr-retention-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const resumes = join(dir, "resumes");
  await mkdir(resumes);
  const keys = {
    old: "00000000-0000-0000-0000-000000000001-old.pdf",
    attached: "00000000-0000-0000-0000-000000000002-attached.pdf",
    new: "00000000-0000-0000-0000-000000000003-new.pdf",
    unknown: "manual.pdf",
  };
  const now = Date.now();
  const old = new Date(now - 48 * 60 * 60 * 1000);
  for (const [kind, file] of Object.entries(keys)) {
    await writeFile(join(resumes, file), kind);
    if (kind !== "new") await utimes(join(resumes, file), old, old);
  }
  const db = { candidate: { findMany: async () => [{ resume: "resumes/" + keys.attached.toUpperCase() }] } };
  assert.deepEqual(await reviewResumeRetention(db, dir, { now }), { eligible: 1, moved: 0 });
  const report = await reviewResumeRetention(db, dir, { now, apply: true });
  assert.equal(report.moved, 1);
  assert.deepEqual((await readdir(resumes)).sort(), [keys.attached, keys.new, keys.unknown].sort());
  assert.equal(await readFile(join(report.target, keys.old), "utf8"), "old");
  assert.equal((await lstat(join(report.target, keys.old))).isFile(), true);
});
