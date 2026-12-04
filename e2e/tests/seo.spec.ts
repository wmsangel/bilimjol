import { test, expect, type Page } from "@playwright/test";

const SEO_PAGES = [
  "/ru",
  "/ky",
  "/ru/games",
  "/ru/tests",
  "/ru/class",
  "/ru/class/3",
  "/ru/matematika",
  "/ru/articles",
  "/ru/subscribe",
  "/ru/about",
] as const;

function originOf(url: string): string {
  return new URL(url).origin;
}

async function seoChecks(page: Page, path: string) {
  const res = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(res!.status()).toBe(200);

  const pageUrl = page.url().replace(/\/$/, "");
  const origin = originOf(pageUrl);

  const h1Count = await page.locator("h1").count();
  expect(h1Count, `${path} should have exactly one h1`).toBe(1);

  const title = await page.title();
  expect(title.trim().length, `${path} title`).toBeGreaterThan(0);

  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description?.trim().length, `${path} description`).toBeGreaterThan(0);

  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(canonical, `${path} canonical`).toBeTruthy();
  expect(canonical!.replace(/\/$/, ""), `${path} canonical matches`).toBe(pageUrl);

  // robots meta is optional — Playwright getAttribute waits for the node, so count first.
  const robotsCount = await page.locator('meta[name="robots"]').count();
  if (robotsCount > 0) {
    const robots = await page.locator('meta[name="robots"]').first().getAttribute("content");
    expect(robots?.toLowerCase() ?? "", `${path} should not noindex`).not.toContain("noindex");
  }

  const hreflangRu = await page.locator('link[rel="alternate"][hreflang="ru"]').getAttribute("href");
  const hreflangKy = await page.locator('link[rel="alternate"][hreflang="ky"]').getAttribute("href");
  expect(hreflangRu, `${path} hreflang ru`).toBeTruthy();
  expect(hreflangKy, `${path} hreflang ky`).toBeTruthy();

  // Mutual: ru ↔ ky share the same path suffix after /ru or /ky.
  const ruPath = new URL(hreflangRu!).pathname;
  const kyPath = new URL(hreflangKy!).pathname;
  expect(ruPath.startsWith("/ru"), `${path} ru hreflang`).toBe(true);
  expect(kyPath.startsWith("/ky"), `${path} ky hreflang`).toBe(true);
  expect(ruPath.slice(3), `${path} mutual path`).toBe(kyPath.slice(3));
  expect(hreflangRu!.startsWith(origin)).toBe(true);
  expect(hreflangKy!.startsWith(origin)).toBe(true);
}

for (const path of SEO_PAGES) {
  test(`SEO invariants on ${path}`, async ({ page }) => {
    await seoChecks(page, path);
  });
}

test("robots.txt returns 200", async ({ request, baseURL }) => {
  const res = await request.get(`${baseURL}/robots.txt`);
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toMatch(/Sitemap:/i);
});

test("sitemap.xml returns 200 and has ≥250 URLs", async ({ request, baseURL }) => {
  const res = await request.get(`${baseURL}/sitemap.xml`);
  expect(res.status()).toBe(200);
  const body = await res.text();
  const urls = body.match(/<url>/g) ?? [];
  expect(urls.length, `sitemap URL count`).toBeGreaterThanOrEqual(250);
});
