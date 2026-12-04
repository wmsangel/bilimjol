import { describe, it, expect, vi, beforeEach } from "vitest";

const gtm = vi.hoisted(() => ({ sendGa4Event: vi.fn() }));
vi.mock("@/lib/gtm", () => gtm);

import { trackCheckoutStep, promoSource, promoFromSearch } from "./paddle";

describe("trackCheckoutStep — шаги чекаута Paddle без персональных данных", () => {
  beforeEach(() => gtm.sendGa4Event.mockClear());

  it("checkout.loaded → checkout_step{item:loaded}", () => {
    trackCheckoutStep({ name: "checkout.loaded", data: { customer: { email: "a@b.c" } } });
    expect(gtm.sendGa4Event).toHaveBeenCalledWith("checkout_step", { item: "loaded" });
  });

  it("отклонённый платёж: тип способа оплаты и код, без email/адреса", () => {
    trackCheckoutStep({
      name: "checkout.payment.failed",
      data: {
        customer: { email: "parent@example.test", address: { country_code: "KG" } },
        payment: { method_details: { type: "card", card: { last4: "4242" } } },
        error: { code: "declined" },
      },
    });
    const [, params] = gtm.sendGa4Event.mock.calls[0];
    expect(params).toEqual({ item: "payment_failed", method: "card", code: "declined" });
    expect(JSON.stringify(params)).not.toContain("example.test");
    expect(JSON.stringify(params)).not.toContain("4242");
  });

  it("ошибка приходит с type вместо name", () => {
    trackCheckoutStep({ type: "checkout.error", code: "transaction_default_checkout_url_not_set", detail: "..." });
    expect(gtm.sendGa4Event).toHaveBeenCalledWith("checkout_step", {
      item: "error",
      code: "transaction_default_checkout_url_not_set",
    });
  });

  it("незнакомые события Paddle не шлём", () => {
    trackCheckoutStep({ name: "checkout.items.updated" });
    trackCheckoutStep(undefined);
    expect(gtm.sendGa4Event).not.toHaveBeenCalled();
  });
});


describe("promo_applied — источник без кода и ПДн", () => {
  beforeEach(() => gtm.sendGa4Event.mockClear());
  it("префикс кода → источник, сам код не отправляется", () => {
    trackCheckoutStep({ name: "checkout.discount.applied", data: { discount: { code: "IGKG1" }, customer: { email: "a@b.c" } } });
    expect(gtm.sendGa4Event).toHaveBeenCalledWith("promo_applied", { source: "instagram" });
    expect(JSON.stringify(gtm.sendGa4Event.mock.calls[0])).not.toContain("IGKG1");
  });
  it("promoSource: telegram / other / мусор", () => {
    expect(promoSource("tgfree")).toBe("telegram");
    expect(promoSource("SPRING")).toBe("other");
    expect(promoSource(undefined)).toBe("other");
  });
});

describe("promoFromSearch — код из ссылки", () => {
  it("валидный код → в верхнем регистре", () => expect(promoFromSearch("?promo=igkg1")).toBe("IGKG1"));
  it("нет параметра или мусор → null", () => {
    expect(promoFromSearch("")).toBeNull();
    expect(promoFromSearch("?promo=<script>")).toBeNull();
    expect(promoFromSearch("?promo=ab")).toBeNull();
  });
});
