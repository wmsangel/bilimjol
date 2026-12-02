// Серверный клиент Paddle Billing API (история/отмена/смена карты в кабинете).
// Включается ОДНОЙ переменной PADDLE_API_KEY: без неё управление подпиской в
// кабинете выключено (раздел показывает только статус и дату). База по умолчанию
// — live (api.paddle.com); для sandbox задать PADDLE_API_BASE=https://api.sandbox.paddle.com.

const API_BASE = (
  process.env.PADDLE_API_BASE ?? "https://api.paddle.com"
).replace(/\/$/, "");

function apiKey(): string {
  return process.env.PADDLE_API_KEY?.trim() ?? "";
}

export interface PaddleApiError extends Error {
  status?: number;
  code?: string;
}

/** true, если серверный Paddle API-ключ задан — тогда доступны история/отмена/карта. */
export function paddleConfigured(): boolean {
  return apiKey().length > 0;
}

async function paddleFetch(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new Error("PADDLE_API_KEY не задан");
  const res = await fetch(`${API_BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(init?.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* не-JSON ответ оставляем null */
  }
  if (!res.ok) {
    // В лог (сервер) кладём статус и тело — чтобы диагностировать причину
    // (403 = нет прав у ключа, 404 = не та среда/подписка, 400 = статус/payload).
    console.error(
      `[paddle] ${init?.method ?? "GET"} ${path} → ${res.status}: ${text.slice(0, 400)}`,
    );
    // Наружу тело не тащим, но статус и код ошибки прикрепляем — чтобы вызывающий
    // мог отличить, например, «уже запланированную отмену» от реальной ошибки.
    const err = new Error(`Paddle API ${res.status} на ${path}`) as PaddleApiError;
    err.status = res.status;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    err.code = (json as any)?.error?.code;
    throw err;
  }
  return json;
}

export interface PaddleTransaction {
  id: string;
  date: string | null;
  status: string;
  amount: string | null; // grand total, строкой из Paddle (в минимальных единицах)
  currency: string | null;
}

/** Список транзакций по конкретной подписке (история списаний). Read-only. */
export async function listTransactions(
  subscriptionId: string,
): Promise<PaddleTransaction[]> {
  const q = new URLSearchParams({
    subscription_id: subscriptionId,
    per_page: "30",
    order_by: "billed_at[DESC]",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await paddleFetch(`/transactions?${q.toString()}`)) as any;
  const data: any[] = Array.isArray(res?.data) ? res.data : [];
  return (
    data
      .map((tx) => ({
        id: String(tx.id ?? ""),
        date: tx.billed_at ?? tx.created_at ?? null,
        status: String(tx.status ?? ""),
        amount: tx.details?.totals?.grand_total ?? null,
        currency: tx.details?.totals?.currency_code ?? tx.currency_code ?? null,
      }))
      // «История списаний» — только реальные состоявшиеся платежи. Отсекаем
      // служебные транзакции на 0.00 (например, смена карты — origin
      // subscription_payment_method_change, статус ready) и незавершённые.
      // «paid» — деньги уже списаны, Paddle ещё не довёл транзакцию до completed:
      // показываем тоже, иначе свежее списание временно пропадает из истории.
      .filter(
        (tx) =>
          (tx.status === "completed" || tx.status === "paid") &&
          Number(tx.amount) > 0,
      )
  );
}

export interface PaddleSubscriptionState {
  /** active | trialing | past_due | paused | canceled */
  status: string;
  /** Запланированное изменение: "cancel" | "pause" | "resume" | null. */
  scheduledAction: string | null;
  /** Конец текущего оплаченного периода (null у canceled/paused). */
  periodEnd: string | null;
  canceledAt: string | null;
}

/** Текущее состояние подписки в Paddle (источник истины для «возобновить»). */
export async function getSubscriptionState(
  subscriptionId: string,
): Promise<PaddleSubscriptionState> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await paddleFetch(`/subscriptions/${subscriptionId}`)) as any;
  const d = res?.data ?? {};
  return {
    status: String(d.status ?? ""),
    scheduledAction: d.scheduled_change?.action ?? null,
    periodEnd: d.current_billing_period?.ends_at ?? d.next_billed_at ?? null,
    canceledAt: d.canceled_at ?? null,
  };
}

/**
 * Снять запланированную отмену (подписка ещё active, отмена стояла на конец
 * периода). Paddle: PATCH /subscriptions/{id} с scheduled_change: null.
 * Денег не списывает — следующее списание пройдёт по прежнему графику.
 */
export async function removeScheduledChange(subscriptionId: string): Promise<void> {
  await paddleFetch(`/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: { scheduled_change: null },
  });
}

/** Отмена подписки в конце оплаченного периода (доступ доживает до currentPeriodEnd). */
export async function cancelSubscription(subscriptionId: string): Promise<void> {
  try {
    await paddleFetch(`/subscriptions/${subscriptionId}/cancel`, {
      method: "POST",
      body: { effective_from: "next_billing_period" },
    });
  } catch (e) {
    // Отмена уже запланирована (повторный клик / рассинхрон локального статуса) —
    // это не ошибка: подписка и так отменяется. Считаем успехом (идемпотентность),
    // чтобы вызывающий привёл локальный статус к "canceled".
    if ((e as PaddleApiError)?.code === "subscription_locked_pending_changes") {
      return;
    }
    throw e;
  }
}

/**
 * Транзакция для смены способа оплаты. Возвращает transactionId, который веб
 * открывает в Paddle.js (Checkout.open({ transactionId })) — там покупатель
 * вводит новую карту. Деньги не списываются.
 */
export async function updatePaymentMethodTransaction(
  subscriptionId: string,
): Promise<string> {
  // Paddle: этот эндпоинт — GET (возвращает готовую транзакцию для смены карты),
  // а не POST. POST отдавал 405 method_not_allowed.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await paddleFetch(
    `/subscriptions/${subscriptionId}/update-payment-method-transaction`,
  )) as any;
  const id = res?.data?.id;
  if (!id) throw new Error("Paddle не вернул transaction id");
  return String(id);
}

/** Годовая цена Bilimjol Premium (price_id в общем Paddle-аккаунте сети). */
export const ANNUAL_PRICE_ID =
  process.env.PADDLE_PRICE_ANNUAL?.trim() || "pri_01m3bx124svzmzasfd2mct47h0";

export interface PlanChangePreview {
  /** Сколько спишется прямо сейчас (минорные единицы валюты, строка как у Paddle) или null. */
  chargeNow: string | null;
  /** Кредит за неиспользованную часть месячного периода (минорные единицы) или null. */
  credit: string | null;
  currency: string;
  /** Следующее списание после смены (ISO) или null. */
  nextBilledAt: string | null;
}

const planChangeBody = (priceId: string) => ({
  items: [{ price_id: priceId, quantity: 1 }],
  // Сразу пересчитываем: зачёт остатка месяца и списание разницы сейчас.
  proration_billing_mode: "prorated_immediately",
  // Не прошла оплата — подписка остаётся на прежнем тарифе.
  on_payment_failure: "prevent_change",
});

/**
 * Точный расчёт смены тарифа БЕЗ изменений и списаний: Paddle PATCH
 * /subscriptions/{id}/preview. Показываем пользователю до подтверждения.
 */
export async function previewPlanChange(
  subscriptionId: string,
  priceId: string = ANNUAL_PRICE_ID,
): Promise<PlanChangePreview> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await paddleFetch(`/subscriptions/${subscriptionId}/preview`, {
    method: "PATCH",
    body: planChangeBody(priceId),
  })) as any;
  const d = res?.data ?? {};
  const totals = d.immediate_transaction?.details?.totals;
  const summary = d.update_summary;
  return {
    chargeNow: totals?.grand_total ?? (summary?.result?.action === "charge" ? summary.result.amount : null) ?? null,
    credit: summary?.credit?.amount ?? null,
    currency: String(d.currency_code ?? summary?.result?.currency_code ?? "USD"),
    nextBilledAt: d.next_billed_at ?? null,
  };
}

/** Смена тарифа: PATCH /subscriptions/{id}. Возвращает новый конец периода. */
export async function changePlan(
  subscriptionId: string,
  priceId: string = ANNUAL_PRICE_ID,
): Promise<{ periodEnd: string | null }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await paddleFetch(`/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: planChangeBody(priceId),
  })) as any;
  const d = res?.data ?? {};
  return { periodEnd: d.current_billing_period?.ends_at ?? d.next_billed_at ?? null };
}
