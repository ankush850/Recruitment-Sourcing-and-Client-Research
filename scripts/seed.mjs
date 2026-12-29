import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

if (existsSync(".env")) process.loadEnvFile(".env");
if (process.env.NODE_ENV === "production" || process.env.SEED_DEMO_DATA !== "true") {
  console.error("Demo seeding requires SEED_DEMO_DATA=true in a development environment.");
  process.exit(1);
}
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./db" && context.parentURL?.endsWith("/src/lib/seed.ts")) {
      return nextResolve("./db.ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { db } = await import("../src/lib/db.ts");
try {
  const { seedDemoData } = await import("../src/lib/seed.ts");
  const result = await seedDemoData();
  if (!result.seeded) console.log(`Seeding skipped: ${result.reason}`);
} finally {
  await db.$disconnect();
}
