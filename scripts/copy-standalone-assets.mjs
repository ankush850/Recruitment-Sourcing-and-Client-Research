import { cp, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

await Promise.all(["scripts", "src/lib", "node_modules"].map((path) =>
  mkdir(".next/standalone/" + path, { recursive: true }),
));

await Promise.all([
  cp(".next/static", ".next/standalone/.next/static", { recursive: true }),
  cp("public", ".next/standalone/public", { recursive: true }),
  cp("scripts/resume-worker.mjs", ".next/standalone/scripts/resume-worker.mjs"),
  cp("src/lib/resume-parser.ts", ".next/standalone/src/lib/resume-parser.ts"),
]);

// Next traces the web server, while Node loads the parser from a separate entry point.
const copied = new Set();
async function copyDependency(name, parent = ".", optional = false) {
  let directory = parent;
  let dependency;
  while (true) {
    const candidate = join(directory, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) {
      dependency = candidate;
      break;
    }
    if (directory === ".") break;
    directory = dirname(directory);
  }
  if (!dependency) {
    if (optional) return;
    throw new Error("Missing résumé parser dependency: " + name);
  }
  if (copied.has(dependency)) return;
  copied.add(dependency);
  const { dependencies = {}, optionalDependencies = {} } = JSON.parse(await readFile(join(dependency, "package.json"), "utf8"));
  await cp(dependency, join(".next/standalone", dependency), { recursive: true });
  await Promise.all([
    ...Object.keys(dependencies).filter((key) => !(key in optionalDependencies))
      .map((key) => copyDependency(key, dependency)),
    ...Object.keys(optionalDependencies).map((key) => copyDependency(key, dependency, true)),
  ]);
}
for (const name of ["pdf-parse", "mammoth", "word-extractor", "yauzl"]) await copyDependency(name);
