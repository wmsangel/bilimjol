import { test, expect } from "@playwright/test";

const PII =
  /@|email|password|phone|телефон|фамилия|passport|cookie|authorization/i;

test("home loads b.js (200) and sends /e without PII", async ({ page }) => {
  const beaconScript = page.waitForResponse(
    (r) =>
      r.url().includes("b.izntools.com/b.js") &&
      r.request().method() === "GET" &&
      r.status() === 200,
    { timeout: 20_000 },
  );

  const eventReq = page.waitForRequest(
    (r) => {
      const u = r.url();
      return u.includes("b.izntools.com/e") || /b\.izntools\.com\/e(\?|$)/.test(u);
    },
    { timeout: 25_000 },
  );

  await page.goto("/ru", { waitUntil: "domcontentloaded" });

  const scriptRes = await beaconScript;
  expect(scriptRes.status()).toBe(200);

  const req = await eventReq;
  const url = req.url();
  const post = req.postData() || "";
  const blob = `${url}\n${post}`;

  expect(PII.test(blob), `PII in beacon payload: ${blob.slice(0, 400)}`).toBe(false);
  // Soft check: payload should look like an event, not an empty leak dump.
  expect(blob.length).toBeGreaterThan(0);
});
