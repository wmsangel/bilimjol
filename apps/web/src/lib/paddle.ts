// Paddle.js оверлей-чекаут (merchant of record). Скрипт грузится лениво —
// только когда пользователь реально открывает оплату. Client-side token
// публичный, его место в коде/публичном env.

import { sendGa4Event } from "@/lib/gtm";

const CLIENT_TOKEN =
  process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN ?? "live_52deec23f0e08b3924d37cb3525";
const PADDLE_ENV = process.env.NEXT_PUBLIC_PADDLE_ENV ?? "production";

export type PlanKey = "monthly" | "annual";

// priceId — из Paddle (product «Bilimjol Premium»). Переопределяются публичным env.
export const PADDLE_PLANS: {
  key: PlanKey;
  priceId: string;
  price: string;
  per: { ru: string; ky: string };
  save?: string;
}[] = [
  {
    key: "monthly",
    priceId:
      process.env.NEXT_PUBLIC_PADDLE_PRICE_MONTHLY ?? "pri_01m3bx11sxnp35sth25ptm90ds",
    price: "$1.99",
    per: { ru: "мес", ky: "ай" },
  },
  {
    key: "annual",
    priceId:
      process.env.NEXT_PUBLIC_PADDLE_PRICE_ANNUAL ?? "pri_01m3bx124svzmzasfd2mct47h0",
    price: "$15.99",
    per: { ru: "год", ky: "жыл" },
    save: "−33%",
  },
];

/* eslint-disable @typescript-eslint/no-explicit-any */

// Шаги внутри оверлея Paddle → событие воронки checkout_step{item}. Нужны, чтобы
// видеть, ГДЕ уходят после открытия чекаута (не загрузился / не выбрали способ /
// платёж отклонён / закрыли). Персональных данных не шлём: только шаг, тип
// способа оплаты (card, paypal…) и код ошибки. Email, имя, адрес из события НЕ берём.
const CHECKOUT_STEPS: Record<string, string> = {
  "checkout.loaded": "loaded",
  "checkout.customer.created": "customer_created",
  "checkout.payment.selected": "payment_selected",
  "checkout.payment.initiated": "payment_initiated",
  "checkout.payment.failed": "payment_failed",
  "checkout.error": "error",
  "checkout.warning": "warning",
  "checkout.closed": "closed",
  "checkout.completed": "completed",
};

// Промокод: событие promo_applied{source} — ИСТОЧНИК кампании по префиксу кода, сам код
// и данные покупателя в событие не попадают. IG* — Instagram, TG* — Telegram, остальное — other.
export function promoSource(code: unknown): string {
  const c = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (/^(IG|INSTA)/.test(c)) return "instagram";
  if (/^TG/.test(c)) return "telegram";
  return "other";
}

export function trackCheckoutStep(ev: any): void {
  const name: string = ev?.name ?? ev?.type ?? "";
  if (name === "checkout.discount.applied") {
    sendGa4Event("promo_applied", { source: promoSource(ev?.data?.discount?.code ?? ev?.data?.discount_code) });
    return;
  }
  const step = CHECKOUT_STEPS[name];
  if (!step) return;
  const method = ev?.data?.payment?.method_details?.type;
  const code = ev?.code ?? ev?.error?.code ?? ev?.data?.error?.code;
  sendGa4Event("checkout_step", {
    item: step,
    ...(typeof method === "string" ? { method: method.slice(0, 30) } : {}),
    ...(typeof code === "string" ? { code: code.slice(0, 40) } : {}),
  });
}

let loading: Promise<any> | null = null;
let onCompleteCb: (() => void) | null = null;

function loadPaddle(): Promise<any> {
  const w = window as any;
  if (w.Paddle) return Promise.resolve(w.Paddle);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    s.async = true;
    s.onload = () => {
      const P = w.Paddle;
      try {
        if (PADDLE_ENV === "sandbox") P.Environment.set("sandbox");
        P.Initialize({
          token: CLIENT_TOKEN,
          eventCallback: (ev: any) => {
            trackCheckoutStep(ev);
            if (ev?.name === "checkout.completed") onCompleteCb?.();
          },
        });
        resolve(P);
      } catch (e) {
        reject(e);
      }
    };
    s.onerror = () => {
      loading = null;
      reject(new Error("paddle.js failed to load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Открывает оверлей-чекаут Paddle. Бросает, если Paddle не удалось загрузить —
 * вызывающий должен показать запасной путь (написать администратору).
 */
/**
 * Открывает Paddle-чекаут по готовой транзакции (смена способа оплаты).
 * transactionId приходит с сервера (update-payment-method-transaction).
 */
export async function openPaddleTransaction(opts: {
  transactionId: string;
  locale?: string;
  onComplete?: () => void;
}): Promise<void> {
  onCompleteCb = opts.onComplete ?? null;
  const P = await loadPaddle();
  P.Checkout.open({
    transactionId: opts.transactionId,
    settings: {
      displayMode: "overlay",
      theme: "light",
      locale: opts.locale === "ky" ? "ru" : opts.locale || "ru",
    },
  });
}

// Промокод из ссылки: /subscribe?promo=IGKG1 → код подставляется в оверлей Paddle (поле скидки
// остаётся доступным). Только безопасная форма кода; код действует на месячную цену, поэтому для
// годовой не передаём. В аналитику сам код не уходит (см. promoSource).
export function promoFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get("promo")?.trim() ?? "";
  return /^[A-Za-z0-9]{3,16}$/.test(v) ? v.toUpperCase() : null;
}

export async function openPaddleCheckout(opts: {
  priceId: string;
  userId?: string;
  email?: string;
  locale?: string;
  onComplete?: () => void;
}): Promise<void> {
  onCompleteCb = opts.onComplete ?? null;
  const P = await loadPaddle();
  const promo =
    opts.priceId === PADDLE_PLANS.find((x) => x.key === "monthly")?.priceId && typeof window !== "undefined"
      ? promoFromSearch(window.location.search)
      : null;
  P.Checkout.open({
    items: [{ priceId: opts.priceId, quantity: 1 }],
    ...(promo ? { discountCode: promo } : {}),
    ...(opts.userId ? { customData: { userId: opts.userId } } : {}),
    ...(opts.email ? { customer: { email: opts.email } } : {}),
    settings: {
      displayMode: "overlay",
      theme: "light",
      locale: opts.locale === "ky" ? "ru" : opts.locale || "ru",
    },
  });
}
