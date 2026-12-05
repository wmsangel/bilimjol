import { test, expect } from "@playwright/test";

test("subscribe: plan toggle, email + CTA visible; no payment click", async ({ page }) => {
  await page.goto("/ru/subscribe", { waitUntil: "domcontentloaded" });

  // Guest checkout is client-only — wait for hydration before toggling plans.
  const email = page.locator('input[type="email"]');
  await expect(email).toBeVisible({ timeout: 15_000 });

  const month = page.getByRole("button", { name: /^Месяц/ });
  const year = page.getByRole("button", { name: /^Год/ });
  await expect(month).toBeVisible();
  await expect(year).toBeVisible();

  // Big price in the plan card (not the "$15.99 за год" blurb elsewhere).
  const bigPrice = page.locator("span.text-5xl").first();
  await expect(bigPrice).toHaveText("$1.99");

  await year.click();
  await expect(bigPrice).toHaveText("$15.99");

  await month.click();
  await expect(bigPrice).toHaveText("$1.99");

  const cta = page.getByRole("button", { name: /Оформить подписку/ });
  await expect(cta).toBeVisible();

  // Explicitly do NOT fill email or click pay.
  await expect(email).toHaveValue("");
});
