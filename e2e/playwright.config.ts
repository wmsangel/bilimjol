import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BASE_URL || "https://bilimjol.com";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    // Stable UA — some edges 403 bare clients.
    userAgent:
      "Mozilla/5.0 (compatible; BilimjolSmoke/1.0; +https://bilimjol.com) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
