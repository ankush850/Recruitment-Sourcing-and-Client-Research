import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const base = process.env.RSCR_TEST_URL || "http://127.0.0.1:3000";
const token = process.env.REGISTRATION_TOKEN;
if (!token) throw new Error("REGISTRATION_TOKEN is required for the disposable test workspace");
let ready = false;
for (let attempt = 0; attempt < 45; attempt++) {
  try {
    ready = (await fetch(base + "/api/auth/status", { signal: AbortSignal.timeout(1000) })).ok;
    if (ready) break;
  } catch {
    // The server might still be starting.
  }
  await delay(1000);
}
assert.ok(ready, "App did not become ready");
const page = await fetch(base);
assert.equal(page.status, 200);
const stylesheet = (await page.text()).match(/href="([^"]+\.css)"/)?.[1];
assert.ok(stylesheet, "Missing stylesheet");
assert.equal((await fetch(new URL(stylesheet, base))).status, 200);

let cookie = "";
async function request(path, status, data, method = data === undefined ? "GET" : "POST") {
  const headers = { cookie };
  if (data !== undefined && !(data instanceof FormData)) headers["content-type"] = "application/json";
  const response = await fetch(base + "/api/" + path, {
    method, headers, body: data instanceof FormData ? data : JSON.stringify(data),
  });
  assert.equal(response.status, status, path);
  if (response.headers.has("set-cookie")) cookie = response.headers.get("set-cookie").split(";")[0];
  return response;
}
const account = { name: "Deployment Test", email: "deployment@example.test", password: "Deployment-test-passphrase" };
await request("auth/register", 403, account);
await request("auth/register", 200, { ...account, token });
await request("auth/login", 200, account);
const form = new FormData();
form.append("file", new Blob([await readFile("scripts/test-resume.docx")]), "fixture.docx");
const upload = await (await request("candidates/parse-resume", 201, form)).json();
assert.equal(upload.parsed.name, "Priya Nair");
const download = "resumes?key=" + encodeURIComponent(upload.resume);
await request(download, 404);
const candidate = await (await request("candidates", 201, { name: upload.parsed.name, resume: upload.resume })).json();
assert.equal((await request(download, 200)).headers.get("cache-control"), "private, no-store");
const job = await (await request("jobs", 201, { title: "Deployment test role" })).json();
await request("applications", 201, { candidateId: candidate.id, jobId: job.id });
await request("candidates/" + candidate.id, 200, undefined, "DELETE");
await request(download, 404);
console.log("Deployment smoke test passed");
