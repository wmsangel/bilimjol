import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { createHmac } from "node:crypto";
import { PaddleWebhookController } from "./paddle-webhook.controller";

const SECRET = "whsec_test_secret";
const FIXED_TS = "1733306400"; // 2024-12-04T10:00:00Z unix — фиксированный

function sign(body: string, secret = SECRET, ts = FIXED_TS) {
  const h1 = createHmac("sha256", secret)
    .update(`${ts}:${body}`)
    .digest("hex");
  return `ts=${ts};h1=${h1}`;
}

function req(raw: string) {
  return { rawBody: Buffer.from(raw, "utf8") } as any;
}

describe("PaddleWebhookController — проверка подписи", () => {
  const billing = { handlePaddleEvent: vi.fn(async () => undefined) };
  const ctrl = new PaddleWebhookController(billing as any);
  const saved = process.env.PADDLE_WEBHOOK_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PADDLE_WEBHOOK_SECRET = SECRET;
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.PADDLE_WEBHOOK_SECRET;
    else process.env.PADDLE_WEBHOOK_SECRET = saved;
  });

  it("неверная подпись → BadRequestException, событие не обрабатывается", async () => {
    const body = JSON.stringify({
      event_type: "subscription.activated",
      data: { id: "sub_1" },
    });
    await expect(
      ctrl.handle(req(body), sign(body, "wrong-secret")),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(billing.handlePaddleEvent).not.toHaveBeenCalled();
  });

  it("пустой заголовок подписи → отказ", async () => {
    const body = "{}";
    await expect(ctrl.handle(req(body), "")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(billing.handlePaddleEvent).not.toHaveBeenCalled();
  });

  it("нет секрета в env → отказ", async () => {
    delete process.env.PADDLE_WEBHOOK_SECRET;
    const body = "{}";
    await expect(
      ctrl.handle(req(body), sign(body)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(billing.handlePaddleEvent).not.toHaveBeenCalled();
  });

  it("верная подпись → handlePaddleEvent вызывается", async () => {
    const body = JSON.stringify({
      event_type: "subscription.activated",
      data: { id: "sub_1", custom_data: { userId: "u1" } },
    });
    const res = await ctrl.handle(req(body), sign(body));
    expect(res).toEqual({ ok: true });
    expect(billing.handlePaddleEvent).toHaveBeenCalledWith(JSON.parse(body));
  });

  it("битое JSON-тело при верной подписи → BadRequestException", async () => {
    const body = "{not-json";
    await expect(
      ctrl.handle(req(body), sign(body)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(billing.handlePaddleEvent).not.toHaveBeenCalled();
  });
});
