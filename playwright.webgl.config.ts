import { defineConfig, devices } from "@playwright/test";

process.env.TZ = "UTC";

const appUrl = process.env.APP_URL ?? "http://localhost:3100";

/**
 * Chromium's flags for a hardware WebGL renderer in headless mode. Linux
 * blocklists most GPUs and falls back to SwiftShader, so it needs ANGLE on
 * the desktop GL driver. macOS keeps its default Metal backend.
 */
const hardwareGpuArgs =
  process.platform === "darwin"
    ? ["--ignore-gpu-blocklist", "--enable-gpu"]
    : ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=gl"];

/**
 * The opt-in WebGL checks of the onboarding globe. Test mode hides the globe,
 * so they run the production build with mocks against the test database, and
 * they need a hardware GPU. Run `bun run build`, then
 * `bun run test:e2e:webgl`.
 *
 * `playwright.config.ts` matches only `*.e2e.ts`, so the regular suite never
 * runs these `*.webgl.ts` files.
 */
export default defineConfig({
  forbidOnly: !!process.env.CI,
  globalSetup: "./playwright/global-setup.ts",
  globalTeardown: "./playwright/global-tear-down.ts",
  projects: [
    {
      name: "chromium-webgl",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: hardwareGpuArgs },
      },
    },
  ],
  reporter: [["list"], ["html", { open: "never" }]],
  retries: 0,
  testDir: "./playwright",
  testMatch: "*.webgl.ts",
  use: {
    baseURL: appUrl,
    timezoneId: "UTC",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "bun run start",
    env: {
      EMAIL_MOCKS: "true",
      MOCKS: "true",
      NODE_ENV: "development",
      PORT: new URL(appUrl).port,
      TZ: "UTC",
    },
    reuseExistingServer: !process.env.CI,
    url: appUrl,
  },
  workers: 1,
});
