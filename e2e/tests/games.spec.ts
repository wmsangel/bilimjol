import { test, expect } from "@playwright/test";

/**
 * Guest visitors see PremiumGate on these games (paywall CTA).
 * That still counts as an interactive element; page must open 200.
 */
const GAMES = [
  "/ru/games/memory",
  "/ru/games/bubbles",
  "/ru/games/word",
] as const;

for (const path of GAMES) {
  test(`game ${path} opens with an interactive element`, async ({ page }) => {
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res!.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();

    // Level buttons / «Играть» for premium, or subscribe CTA for guests.
    const interactive = page
      .locator("main")
      .locator('a, button, [role="button"], canvas, input')
      .first();
    await expect(interactive).toBeVisible({ timeout: 15_000 });
  });
}
