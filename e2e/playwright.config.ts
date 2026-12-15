import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 90_000,
  expect: {
    timeout: 45_000,
  },
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ["./reporters/excel-reporter.mjs"],
  ],
  use: {
    baseURL: "https://sna-square-student-portal.vercel.app",
    actionTimeout: 30_000,
    screenshot: "only-on-failure",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
