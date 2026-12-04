import { test, expect } from "@playwright/test";

test("subscribe: plan toggle, email + CTA visible; no payment click", async ({ page }) => {
  await page.goto("/ru/subscribe", { waitUntil: "domcontentloaded" });

  const month = page.getByRole("button", { name: /^Месяц/ });
  const year = page.getByRole("button", { name: /^Год/ });
  await expect(month).toBeVisible();
  await expect(year).toBeVisible();

  // Default is monthly.
  await expect(page.getByText("$1.99", { exact: true }).first()).toBeVisible();

  await year.click();
  await expect(page.getByText("$15.99", { exact: true }).first()).toBeVisible();

  await month.click();
  await expect(page.getByText("$1.99", { exact: true }).first()).toBeVisible();

  const email = page.locator('input[type="email"]');
  await expect(email).toBeVisible();

  const cta = page.getByRole("button", { name: /Оформить подписку/ });
  await expect(cta).toBeVisible();

  // Explicitly do NOT fill email or click pay.
  await expect(email).toHaveValue("");
});
