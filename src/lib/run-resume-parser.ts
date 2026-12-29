import { execFile } from "node:child_process";
import { resolve } from "node:path";
import type { ParsedResume } from "@/lib/resume-parser";
import { ApiError } from "@/lib/api";

let active = 0;

export async function parseResumeInWorker(bytes: Buffer, extension: string): Promise<ParsedResume | null> {
  if (active >= 2) throw new ApiError(503, "Résumé parsing is busy. Try again shortly.", { "Retry-After": "5" });
  active++;
  try {
    return await new Promise((resolveResult, reject) => {
      const child = execFile(process.execPath, [
        "--max-old-space-size=128",
        resolve("scripts/resume-worker.mjs"),
        "resume" + extension,
      ], {
        timeout: 8_000,
        maxBuffer: 32 * 1024,
        windowsHide: true,
        env: { NODE_ENV: "production", ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {}) },
      }, (error, stdout) => {
        if (error) return reject(error);
        try {
          resolveResult(JSON.parse(stdout) as ParsedResume | null);
        } catch (parseError) {
          reject(parseError);
        }
      });
      // The worker can reject early and close stdin before the upload is written.
      child.stdin?.on("error", () => {});
      child.stdin?.end(bytes);
    });
  } finally {
    active--;
  }
}
