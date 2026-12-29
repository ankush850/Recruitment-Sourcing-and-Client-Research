import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:34881",
    ...(process.env.RSCR_BROWSER_CHANNEL ? { channel: process.env.RSCR_BROWSER_CHANNEL } : {}),
  },
  webServer: {
    command: "node tests/browser/server.mjs",
    url: "http://127.0.0.1:34881/api",
    timeout: 45_000,
  },
});
