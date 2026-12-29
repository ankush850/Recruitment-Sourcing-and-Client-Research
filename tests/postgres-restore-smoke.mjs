import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const [phase, endpoint, snapshot] = process.argv.slice(2);
const credentials = { email: "deployment@example.test", password: "Deployment-test-passphrase" };
const inactive = { email: "restore-inactive@example.test", password: "Restore-inactive-passphrase" };
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
let cookie = "";

async function request(route, status, body, method = body ? "POST" : "GET") {
  const headers = { cookie };
  if (body && !(body instanceof FormData)) headers["content-type"] = "application/json";
  const response = await fetch(endpoint + "/api/" + route, {
    headers, method, body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, status, route);
  const issued = response.headers.get("set-cookie");
  if (issued) cookie = issued.split(";")[0];
  return response;
}

async function ready() {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await fetch(endpoint + "/api/auth/status").then((response) => response.ok, () => false)) return;
    await delay(500);
  }
  assert.fail("Restore verification app did not become ready");
}

await ready();
switch (phase) {
  case "capture": {
    await request("auth/login", 200, credentials);
    const originalCookie = cookie;
    await request("auth/logout", 200, {});
    cookie = originalCookie;
    await request("auth/me", 401);
    await request("auth/login", 200, credentials);
    const bytes = await readFile("scripts/test-resume.docx");
    const form = new FormData();
    form.append("file", new Blob([bytes]), "restore-fixture.docx");
    const uploaded = await (await request("candidates/parse-resume", 201, form)).json();
    const name = "PostgreSQL paired restore fixture";
    const candidate = await (await request("candidates", 201, { name, resume: uploaded.resume })).json();
    await writeFile(snapshot, JSON.stringify({ id: candidate.id, name, key: uploaded.resume, digest: hash(bytes) }));
    await request("auth/register", 200, {
      name: "Inactive restore fixture",
      ...inactive,
      token: process.env.REGISTRATION_TOKEN,
    });
    break;
  }
  case "verify": {
    await request("auth/login", 401, inactive);
    const login = await request("auth/login", 200, credentials);
    assert.match(login.headers.get("set-cookie"), /; Secure(?:;|$)/);
    const expected = JSON.parse(await readFile(snapshot, "utf8"));
    const candidate = await (await request("candidates/" + expected.id, 200)).json();
    assert.equal(candidate.name, expected.name);
    assert.equal(candidate.resume, expected.key);
    const download = await request("resumes?key=" + encodeURIComponent(candidate.resume), 200);
    assert.equal(hash(Buffer.from(await download.arrayBuffer())), expected.digest);
    console.log("PostgreSQL candidate and attached résumé restored together, with a matching SHA-256 over HTTPS.");
    break;
  }
  case "disabled":
    await request("auth/login", 401, credentials);
    break;
  case "enabled":
    await request("auth/login", 200, credentials);
    await request("auth/me", 200);
    break;
  default:
    throw new Error("Unknown restore verification phase");
}
