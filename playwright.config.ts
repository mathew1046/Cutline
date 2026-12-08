import { defineConfig, devices } from "@playwright/test";
import { appOrigin, appPort, stubKey, stubModel, stubOrigin, stubPort } from "./tests/e2e/fixtures/harness";

if (appPort === stubPort) throw new Error("Cutline E2E app and stub ports must be different.");

// Use CUTLINE_E2E_SERVER=production after npm run build to test the built app.
const appScript = process.env.CUTLINE_E2E_SERVER === "production" ? "start" : "dev";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1, // The loopback HTTP fixture records a shared trace of upstream requests.
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: appOrigin,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      name: "OpenAI test stub",
      command: "node tests/e2e/fixtures/openai-stub.mjs",
      url: `${stubOrigin}/health`,
      env: { CUTLINE_STUB_PORT: String(stubPort) },
      reuseExistingServer: false,
    },
    {
      name: "Cutline",
      command: `npm run ${appScript} -- --hostname 127.0.0.1 --port ${appPort}`,
      url: appOrigin,
      env: {
        OPENAI_BASE_URL: `${stubOrigin}/v1`,
        OPENAI_API_KEY: stubKey,
        OPENAI_MODEL: stubModel,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      reuseExistingServer: false, // Never send E2E data through an independently configured app.
      timeout: 120_000,
    },
  ],
});
