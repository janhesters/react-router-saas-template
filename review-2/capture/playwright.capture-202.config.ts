import { defineConfig, devices } from "@playwright/test";

process.env.TZ = "UTC";

export default defineConfig({
  globalSetup: "./playwright/global-setup.ts",
  globalTeardown: "./playwright/global-tear-down.ts",
  projects: [
    {
      name: "capture",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: process.env.GPU ? ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=gl"] : [],
        },
      },
    },
  ],
  reporter: [["list"]],
  retries: 0,
  testDir: "./playwright",
  testMatch: process.env.MATCH ?? "zz-capture-202.capture.ts",
  timeout: 180_000,
  use: { baseURL: process.env.APP_URL, timezoneId: "UTC" },
  workers: 1,
});
