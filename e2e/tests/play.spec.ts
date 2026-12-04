import { test, expect } from "@playwright/test";

test("play: open topic, answer first task, see explanation", async ({ page }) => {
  test.setTimeout(60_000);

  await page.goto("/ru/play", { waitUntil: "domcontentloaded" });

  // 1. Helper — first free character «Лисёнок»
  await expect(page.getByText("Выбери помощника")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Лисёнок/ }).click();
  await page.getByRole("button", { name: /Поехали/ }).first().click();

  // 2. Grade — a11y name is «1 1 класс»; bare /1 класс/ also matches «11 класс».
  await expect(page.getByText("Выбери класс")).toBeVisible();
  await page.getByRole("button", { name: /^1\s+1\s+класс$/ }).click();

  // 3. Subject — pick «Всё вместе» or first subject
  await expect(page.getByText("Что порешаем?")).toBeVisible();
  const allTogether = page.getByRole("button", { name: /Всё вместе/ });
  if (await allTogether.isVisible().catch(() => false)) {
    await allTogether.click();
  } else {
    await page.locator("main button").nth(1).click();
  }

  // 4. Topic map
  await expect(page.getByText("Выбери тему")).toBeVisible({ timeout: 15_000 });
  const topicBtn = page.locator("main button[aria-label]").first();
  await expect(topicBtn).toBeVisible();
  await topicBtn.click();

  // 5. Answer first task
  const check = page.getByRole("button", { name: /^Проверить$/ });
  await expect(check).toBeVisible({ timeout: 15_000 });

  const numberInput = page
    .locator('main input[type="text"], main input[type="number"], main input:not([type])')
    .first();

  if (await numberInput.isVisible().catch(() => false)) {
    await numberInput.fill("1");
  } else {
    // Answer grid is the only div.mt-6 with choice buttons (map chrome lives elsewhere).
    const option = page.locator("div.mt-6 button").first();
    await expect(option).toBeVisible();
    await option.click();
  }

  await expect(check).toBeEnabled();
  await check.click();

  // Explanation / разбор appears after answer (helper bubble + panel can both match).
  await expect(
    page.getByText(/Почему так|Давай разберёмся|Правильно|Не совсем/).first(),
  ).toBeVisible({ timeout: 10_000 });
});
