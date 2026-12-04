import { test, expect, devices } from "@playwright/test";

// devices["iPhone 13"] sets defaultBrowserType: "webkit". Stay on chromium
// (only browser installed in this package) and keep the iPhone viewport/UA.
const { defaultBrowserType: _webkit, ...iphoneChrome } = devices["iPhone 13"];
void _webkit;

test.use({ ...iphoneChrome });

for (const path of ["/ru", "/ru/subscribe"] as const) {
  test(`no horizontal scroll on ${path} (iPhone 13)`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    expect(
      scrollWidth,
      `${path}: scrollWidth ${scrollWidth} > clientWidth ${clientWidth}`,
    ).toBeLessThanOrEqual(clientWidth + 1);
  });
}
