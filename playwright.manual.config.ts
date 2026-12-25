import { defineConfig, devices } from "@playwright/test";
import config from "./playwright.config";
import { introSeen } from "./tests/support/intro";
// /manual/ on both servers, from the built dist/. Cloudflare runs through the
// real `wrangler dev`: its assets layer (not the Worker) answers these paths,
// which the Miniflare browser fixture does not reproduce.
const node = "http://localhost:3188",
  cloudflare = "http://localhost:8789";
const desktop = {
  ...devices["Desktop Chrome"],
  viewport: { width: 1440, height: 1000 },
};
export default defineConfig({
  ...config,
  testDir: "./tests/manual",
  outputDir: "test-results/manual",
  timeout: 90_000,
  workers: 1,
  use: { ...config.use, storageState: introSeen(node, cloudflare) },
  projects: [
    { name: "node", use: { ...desktop, baseURL: node } },
    { name: "cloudflare", use: { ...desktop, baseURL: cloudflare } },
  ],
  webServer: [
    {
      command: "node server/index.ts",
      env: {
        PORT: "3188",
        PUBLIC_ORIGIN: node,
        DATA_DIR: "test-results/manual-data",
      },
      url: `${node}/healthz`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npx wrangler dev --port 8789 --var PUBLIC_ORIGIN:${cloudflare} --persist-to test-results/manual-wrangler`,
      env: { CI: "1", WRANGLER_SEND_METRICS: "false" },
      url: `${cloudflare}/healthz`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
