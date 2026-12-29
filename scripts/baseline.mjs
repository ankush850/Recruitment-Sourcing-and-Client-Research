import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const containerSchema = existsSync("active-schema") ? readFileSync("active-schema", "utf8").trim() : "";
const schema = process.argv[2] || containerSchema || "prisma/schema.prisma";
const provider = /provider\s*=\s*"postgresql"/.test(readFileSync(schema, "utf8")) ? "postgresql" : "sqlite";
const prisma = "node_modules/prisma/build/index.js";
const initialMigration = "20261229000000_baseline";

function runPrisma(args) {
  const result = spawnSync(process.execPath, [prisma, ...args], { stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status;
}

// Compare against the original migration so later migrations remain unapplied.
const match = runPrisma([
  "migrate", "diff", "--from-schema-datasource", schema,
  "--to-schema-datamodel", `prisma/baselines/${provider}.prisma`, "--exit-code",
]);
if (match !== 0) {
  console.error("The database could not be matched to the baseline. No migration was marked as applied.");
  process.exit(1);
}
process.exit(runPrisma(["migrate", "resolve", "--applied", initialMigration, "--schema", schema]) ?? 1);
