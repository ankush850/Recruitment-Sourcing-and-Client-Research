import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    }
    if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts")) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { BasicResumeParser } = await import("../src/lib/resume-parser.ts");
const parser = new BasicResumeParser();

test(" extracts accents, decimals, and contact details after unrelated numbers", () => {
  const result = parser.parse("Data Analyst\nJosé García\n2020-2023\nPhone: +91 98765 12345\n2.5 years of experience");
  assert.equal(result.name, "José García");
  assert.equal(result.phone, "+91 98765 12345");
  assert.equal(result.experience, "2.5 years");
});

test("does not convert a graduation date into employment experience", () => {
  assert.equal(parser.parse("José García\nEducation\nB.Tech 2018").experience, "");
  assert.equal(parser.parse("José García\nEducation\n4 years of study").experience, "");
});

test("reads the included PDF and DOCX and retains later skills", async () => {
  for (const [ext, name] of [["pdf", "Rahul Malhotra"], ["docx", "Priya Nair"]]) {
    const filename = "test-resume." + ext;
    const bytes = await readFile(new URL("../scripts/" + filename, import.meta.url));
    const result = parser.parse(await parser.extractText(bytes, filename));
    assert.equal(result.name, name);
    assert.ok(result.email && result.phone && result.education);
    if (ext === "pdf") {
      assert.ok(result.skills.split(", ").includes("Jest"));
      assert.ok(!result.skills.split(", ").includes("REST"));
    }
  }
});

let directory;
let db;
let session;
let candidateId;
const password = "example-first-account-pass";
const register = await import("../src/app/api/auth/register/route.ts");
const jobs = await import("../src/app/api/jobs/route.ts");
const candidates = await import("../src/app/api/candidates/route.ts");
const applications = await import("../src/app/api/applications/route.ts");
const interviews = await import("../src/app/api/interviews/route.ts");
const dashboard = await import("../src/app/api/dashboard/route.ts");
const passwords = await import("../src/app/api/auth/password/route.ts");

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "rscr-tests-"));
  const database = join(directory, "test.db");
  await writeFile(database, "");
  process.env.DATABASE_URL = "file:" + database.replaceAll("\\", "/");
  process.env.UPLOAD_DIR = join(directory, "uploads");
  process.env.JWT_SECRET = "rscr-test-secret-for-disposable-database";
  delete process.env.REGISTRATION_TOKEN;
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], { stdio: "pipe" });
  ({ db } = await import("../src/lib/db.ts"));
});

after(async () => {
  await db?.$disconnect();
  if (directory) await rm(directory, { recursive: true, force: true });
});

function request(body, cookie, method = body === undefined ? "GET" : "POST") {
  return new Request("http://localhost/api/test", {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("allows only one concurrent bootstrap registration and protects shared records", async () => {
  const makeAccount = (email) => register.POST(request({ name: "Example User", email, password }));
  const outcomes = await Promise.all([makeAccount("first@example.test"), makeAccount("second@example.test")]);
  const successes = outcomes.filter((response) => response.ok);
  if (successes.length) session = successes[0].headers.get("set-cookie").split(";")[0];
  assert.equal(successes.length, 1);
  assert.ok([403, 409].includes(outcomes.find((response) => !response.ok).status));
  assert.equal((await makeAccount("stranger@example.test")).status, 403);
  assert.equal((await jobs.GET(request())).status, 401);
  assert.equal((await jobs.GET(request(undefined, "rscr_session=%ZZ"))).status, 401);
});

test("rejects non-object JSON and invalid interview dates", async () => {
  assert.equal((await jobs.POST(request(null, session))).status, 400);
  const candidate = await candidates.POST(request({ name: "Example Person" }, session));
  assert.equal(candidate.status, 201);
  candidateId = (await candidate.json()).id;
  const open = await jobs.POST(request({ title: "Open role" }, session));
  const app = await applications.POST(request({ candidateId, jobId: (await open.json()).id }, session));
  assert.equal(app.status, 201);
  const applicationId = (await app.json()).id;
  assert.equal((await interviews.POST(request({ applicationId, interviewer: "Example Interviewer", date: "2025-02-29", time: "10:00" }, session))).status, 400);
  assert.equal((await interviews.POST(request({ applicationId, interviewer: "Example Interviewer", date: "2000-02-29", time: "10:00" }, session))).status, 201);
  assert.equal((await (await dashboard.GET(request(undefined, session))).json()).stats.upcomingInterviews, 0);
});

test("rejects direct API applications to closed jobs", async () => {
  const job = await jobs.POST(request({ title: "Closed role", status: "Closed" }, session));
  assert.equal(job.status, 201);
  const candidate = await candidates.POST(request({ name: "Another Person" }, session));
  assert.equal(candidate.status, 201);
  assert.equal((await applications.POST(request({ candidateId: (await candidate.json()).id, jobId: (await job.json()).id }, session))).status, 409);
});

test("password change revokes previous sessions and refreshes the current cookie", async () => {
  const response = await passwords.PUT(request({ currentPassword: password, newPassword: "example-updated-account-pass" }, session, "PUT"));
  assert.equal(response.status, 200);
  assert.equal((await jobs.GET(request(undefined, session))).status, 401);
  const replacement = response.headers.get("set-cookie")?.split(";")[0];
  assert.ok(replacement);
  assert.equal((await jobs.GET(request(undefined, replacement))).status, 200);
});
