import { test, expect } from "@playwright/test";

const PII =
  /@|email|password|phone|телефон|фамилия|passport|cookie|authorization/i;

test("home loads b.js with 200", async ({ page }) => {
  const beaconScript = page.waitForResponse(
    (r) =>
      r.url().includes("b.izntools.com/b.js") &&
      r.request().method() === "GET" &&
      r.status() === 200,
    { timeout: 20_000 },
  );

  await page.goto("/ru", { waitUntil: "domcontentloaded" });
  const scriptRes = await beaconScript;
  expect(scriptRes.status()).toBe(200);
});

// Site finding (see FINDINGS.md): /ru has no Track / page_view via izn-beacon,
// so /e is not sent on the home page alone. Keep the assertion, mark fixme.
test.fixme(
  "home sends /e without PII",
  async ({ page }) => {
    const eventReq = page.waitForRequest(
      (r) => {
        const u = r.url();
        return u.includes("b.izntools.com/e") || /b\.izntools\.com\/e(\?|$)/.test(u);
      },
      { timeout: 25_000 },
    );

    await page.goto("/ru", { waitUntil: "domcontentloaded" });

    const req = await eventReq;
    const url = req.url();
    const post = req.postData() || "";
    const blob = `${url}\n${post}`;

    expect(PII.test(blob), `PII in beacon payload: ${blob.slice(0, 400)}`).toBe(false);
    expect(blob.length).toBeGreaterThan(0);
  },
);
