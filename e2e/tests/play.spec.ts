import { test, expect } from "@playwright/test";

test("play: open topic, answer first task, see explanation", async ({ page }) => {
  await page.goto("/ru/play", { waitUntil: "domcontentloaded" });

  // 1. Helper — first free character «Лисёнок»
  await expect(page.getByText("Выбери помощника")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /Лисёнок/ }).click();
  await page.getByRole("button", { name: /Поехали/ }).first().click();

  // 2. Grade
  await expect(page.getByText("Выбери класс")).toBeVisible();
  await page.getByRole("button", { name: /1 класс/ }).click();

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
  const topicBtn = page.locator('main button[aria-label]').first();
  await expect(topicBtn).toBeVisible();
  await topicBtn.click();

  // 5. Answer first task (single_choice / multi / number / etc.)
  const check = page.getByRole("button", { name: /^Проверить$/ });
  await expect(check).toBeVisible({ timeout: 15_000 });

  // Prefer a choice option if present; otherwise fill number input.
  const choice = page.locator("main button").filter({ hasNotText: /Проверить|К карте|Нашли ошибку/ }).first();
  const numberInput = page.locator('main input[type="text"], main input[type="number"], main input:not([type])').first();

  if (await numberInput.isVisible().catch(() => false)) {
    await numberInput.fill("1");
  } else {
    // Click first answer-looking control that is not the check button.
    const options = page.locator("main button:not(:disabled)");
    const count = await options.count();
    for (let i = 0; i < count; i++) {
      const label = (await options.nth(i).innerText()).trim();
      if (/Проверить|К карте|Нашли ошибку|Разобраться|🔊/.test(label)) continue;
      await options.nth(i).click();
      break;
    }
  }

  await check.click();

  // Explanation / разбор appears after answer.
  await expect(
    page.getByText(/Почему так|Давай разберёмся|Правильно|Не совсем/),
  ).toBeVisible({ timeout: 10_000 });
});
