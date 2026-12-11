import { defineConfig } from "@playwright/test";

/**
 * Browser tests run against a server you start yourself, because the app needs
 * a database and a session to render its real pages. Set E2E_BASE_URL and the
 * specs use it; leave it unset and they skip, so `npm test` stays offline.
 *
 * `channel: "chrome"` uses the Chrome already on the machine (or the one GitHub
 * runners ship with), so nothing downloads a browser.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    trace: "off",
  },
});
