import { test, expect, devices } from "@playwright/test";

const iphone = devices["iPhone 13"];

test.use({ ...iphone });

for (const path of ["/ru", "/ru/subscribe"] as const) {
  test(`no horizontal scroll on ${path} (iPhone 13)`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    expect(scrollWidth, `${path}: scrollWidth ${scrollWidth} > clientWidth ${clientWidth}`).toBeLessThanOrEqual(
      clientWidth + 1,
    );
  });
}
