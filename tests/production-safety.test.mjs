import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { readBoundedBody, readJson } = await import("../src/lib/api.ts");

test("rejects oversized bodies even without Content-Length", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(64));
      controller.enqueue(new Uint8Array(64));
      controller.close();
    },
  });
  const request = new Request("https://rscr.example.test/api", { method: "POST", body: stream, duplex: "half" });
  await assert.rejects(readBoundedBody(request, 100), { status: 413 });
});

test("blocks cross-site browser writes", async () => {
  const request = new Request("https://rscr.example.test/api", {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site" },
    body: "{}",
  });
  await assert.rejects(readJson(request), { status: 403 });
});

test("production startup refuses the example secret and short registration tokens", () => {
  const check = (JWT_SECRET, REGISTRATION_TOKEN = "") => spawnSync(process.execPath, [
    "scripts/start.mjs", "--check",
  ], { env: { ...process.env, JWT_SECRET, REGISTRATION_TOKEN }, encoding: "utf8" });
  assert.equal(check("rscr-dev-secret-change-me-in-production").status, 1);
  assert.equal(check("test-only-production-secret-of-sufficient-length", "short").status, 1);
  assert.equal(check("test-only-production-secret-of-sufficient-length").status, 0);
});
