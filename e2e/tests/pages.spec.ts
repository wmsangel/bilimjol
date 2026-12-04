import { test, expect } from "@playwright/test";

/** Path + substring that must appear in the rendered page (title or body). */
const PAGES: { path: string; text: string }[] = [
  // ru
  { path: "/ru", text: "Bilimjol" },
  { path: "/ru/play", text: "помощника" },
  { path: "/ru/games", text: "Игры" },
  { path: "/ru/tests", text: "Тесты" },
  { path: "/ru/class", text: "классам" },
  { path: "/ru/class/3", text: "3 класса" },
  { path: "/ru/matematika", text: "Математика" },
  { path: "/ru/articles", text: "Полезные материалы" },
  { path: "/ru/subscribe", text: "Полный доступ" },
  { path: "/ru/about", text: "О проекте" },
  { path: "/ru/privacy", text: "конфиденциальности" },
  { path: "/ru/terms", text: "соглашение" },
  // ky
  { path: "/ky", text: "Bilimjol" },
  { path: "/ky/play", text: "Жардамчы" },
  { path: "/ky/games", text: "Оюндар" },
  { path: "/ky/tests", text: "Тесттер" },
  { path: "/ky/class", text: "Класстар" },
  { path: "/ky/class/3", text: "3-класс" },
  { path: "/ky/matematika", text: "Математика" },
  { path: "/ky/articles", text: "Пайдалуу" },
  { path: "/ky/subscribe", text: "жеткиликтүүлүк" },
  { path: "/ky/about", text: "Bilimjol" },
  { path: "/ky/privacy", text: "Купуялык" },
  { path: "/ky/terms", text: "келишими" },
];

for (const { path, text } of PAGES) {
  test(`page ${path} is 200 and contains «${text}»`, async ({ page }) => {
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res, `no response for ${path}`).not.toBeNull();
    expect(res!.status(), `${path} status`).toBe(200);
    await expect(page.locator("body")).toContainText(text, { timeout: 15_000 });
  });
}
