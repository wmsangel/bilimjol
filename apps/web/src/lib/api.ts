// Клиент backend API izn.study. Токены хранятся в localStorage.

const BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const AUTH_KEY = "izn.study:auth:v1";
const CHILD_KEY = "izn.study:childId:v1";

export interface AuthUser {
  id: string;
  email: string;
  locale: string;
  country: string | null;
  role?: string;
}

interface AuthState {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface Child {
  id: string;
  name: string;
  avatarHelperId: string;
  grade: number;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: unknown,
  ) {
    super(`API ${status}`);
  }
}

export function loadAuth(): AuthState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as AuthState) : null;
  } catch {
    return null;
  }
}

function saveAuth(auth: AuthState) {
  window.localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

export function clearAuth() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(AUTH_KEY);
  window.localStorage.removeItem(CHILD_KEY);
}

/** Полностью очищает локальные данные пользователя (при выходе). */
export function clearLocalUserData() {
  if (typeof window === "undefined") return;
  for (const key of [
    AUTH_KEY,
    CHILD_KEY,
    "izn.study:progress:v1",
    "izn.study:stats:v1",
    "izn.study:helper:v1",
  ]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // no-op
    }
  }
}

export function isLoggedIn(): boolean {
  return loadAuth() !== null;
}

export function loadChildId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(CHILD_KEY);
}

export function saveChildId(id: string) {
  window.localStorage.setItem(CHILD_KEY, id);
}

async function doRefresh(): Promise<boolean> {
  const auth = loadAuth();
  if (!auth?.refreshToken) return false;
  const usedToken = auth.refreshToken;
  const res = await fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: usedToken }),
  });
  if (!res.ok) {
    // Защита от кросс-таб гонки: другой контекст (вкладка) мог уже обновить
    // токен по ротации — тогда в общем localStorage лежит ДРУГОЙ refresh-токен.
    // Не роняем сессию, если токен уже сменился не нами.
    const now = loadAuth();
    if (now && now.refreshToken !== usedToken) return true;
    clearAuth();
    return false;
  }
  const data = (await res.json()) as {
    accessToken: string;
    refreshToken: string;
  };
  saveAuth({ ...auth, ...data });
  return true;
}

// Single-flight. Сервер ротирует refresh-токен (одноразовый: /auth/refresh
// ревокает старый и выдаёт новый). Когда access-токен истекает, страница шлёт
// несколько запросов разом — все получают 401 и зовут refresh. Без общей блокировки
// параллельные вызовы уходят со СТАРЫМ токеном: первый его ревокает, остальные
// падают → clearAuth → пользователя выкидывает. Делаем ОДИН refresh на всех ждущих.
let refreshInFlight: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const auth = loadAuth();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      // Content-Type ставим только при наличии тела: Fastify отклоняет пустое
      // тело с content-type application/json (ломало POST без тела — отмену и
      // смену карты).
      ...(options.body != null ? { "Content-Type": "application/json" } : {}),
      ...(auth ? { Authorization: `Bearer ${auth.accessToken}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (res.status === 401 && retry && auth?.refreshToken) {
    if (await tryRefresh()) return request<T>(path, options, false);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

// ── Auth ──
export async function register(
  email: string,
  password: string,
  locale: string,
  country?: string,
) {
  const data = await request<AuthState>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, locale, country }),
  });
  saveAuth(data);
  return data;
}

export async function login(email: string, password: string) {
  const data = await request<AuthState>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  saveAuth(data);
  return data;
}

/** Гостевой старт оплаты: создаёт беспарольный аккаунт по email и логинит.
 *  Бросает ApiError(409), если email уже занят — тогда предлагаем войти. */
export async function guestStart(email: string, locale: string) {
  const data = await request<AuthState>("/auth/guest", {
    method: "POST",
    body: JSON.stringify({ email, locale }),
  });
  saveAuth(data);
  return data;
}

/** Установка пароля по токену из письма (set-password-ссылка) — логинит. */
export async function setPassword(token: string, password: string) {
  const data = await request<AuthState>("/auth/set-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
  saveAuth(data);
  return data;
}

export async function logout() {
  const auth = loadAuth();
  if (auth) {
    await request("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken: auth.refreshToken }),
    }).catch(() => undefined);
  }
  clearLocalUserData();
}

// ── Children ──
export function listChildren() {
  return request<Child[]>("/children", { method: "GET" });
}

export function createChild(name: string, avatarHelperId: string, grade: number) {
  return request<Child>("/children", {
    method: "POST",
    body: JSON.stringify({ name, avatarHelperId, grade }),
  });
}

// ── Progress ──
export interface ServerState {
  progress: Record<string, { correct: boolean }>;
  stats: {
    streakCount: number;
    lastActiveDate: string | null;
    dailyDate: string | null;
    dailySolved: number;
    unlockedHelpers: string[];
    spentStars: number;
    totalAnswered: number;
    totalCorrect: number;
    timeSpentSec: number;
  };
  outfit?: Record<string, string>;
  helperId?: string;
}

/** Что заливаем на сервер (герой шлётся как avatarHelperId). */
export type SyncSnapshot = Omit<ServerState, "helperId"> & {
  avatarHelperId?: string;
};

export function getState(childId: string) {
  return request<ServerState>(`/children/${childId}/state`, { method: "GET" });
}

// ── Подписка ──
export interface Entitlement {
  premium: boolean;
  until: string | null;
  plan: string | null;
}

export function getEntitlement() {
  return request<Entitlement>("/billing/entitlement", { method: "GET" });
}

// Сводка подписки для кабинета (статус, дата продления/окончания).
// managementEnabled=true, когда задан серверный Paddle API-ключ → доступны
// история списаний, отмена и смена карты.
export type SubscriptionInfo =
  | { hasSubscription: false; managementEnabled: boolean }
  | {
      hasSubscription: true;
      status: string; // active | canceled | expired
      active: boolean;
      plan: string;
      provider: string;
      currentPeriodEnd: string | null; // null — бессрочный служебный доступ (админ)
      cancelAtPeriodEnd: boolean;
      managementEnabled: boolean;
    };

export function getSubscription() {
  return request<SubscriptionInfo>("/billing/subscription", { method: "GET" });
}

export interface BillingTransaction {
  id: string;
  date: string | null;
  status: string;
  amount: string | null;
  currency: string | null;
}

export function getTransactions() {
  return request<{ enabled: boolean; items: BillingTransaction[] }>(
    "/billing/transactions",
    { method: "GET" },
  );
}

export function cancelSubscription() {
  return request<{ ok: boolean; cancelAtPeriodEnd: boolean; until: string }>(
    "/billing/cancel",
    { method: "POST" },
  );
}

// Возобновление отменённой подписки. mode "resumed" — отмена была запланирована
// и снята (денег не списано); mode "checkout" — подписка в Paddle уже завершена,
// нужен новый чекаут (его открывает клиент).
export function resumeSubscription() {
  return request<{ ok: boolean; mode: "resumed" | "checkout"; until: string | null }>(
    "/billing/resume",
    { method: "POST" },
  );
}

export function startPaymentMethodUpdate() {
  return request<{ transactionId: string }>("/billing/payment-method", {
    method: "POST",
  });
}

export function checkout(plan = "monthly", provider = "dev") {
  return request<{ premium: boolean; until: string | null; redirectUrl: string | null }>(
    "/billing/checkout",
    { method: "POST", body: JSON.stringify({ plan, provider }) },
  );
}

// ── Админка ──
export interface AdminStats {
  users: number;
  children: number;
  activeSubscriptions: number;
  premiumUsers: number;
  totalAnswered: number;
  totalCorrect: number;
  timeSpentSec: number;
}

export interface AdminUser {
  id: string;
  email: string;
  country: string | null;
  role: string;
  createdAt: string;
  children: number;
  premium: boolean;
  totalAnswered: number;
  totalCorrect: number;
  timeSpentSec: number;
}

export function getAdminStats() {
  return request<AdminStats>("/admin/stats", { method: "GET" });
}

export function getAdminUsers(limit = 50, offset = 0) {
  return request<AdminUser[]>(`/admin/users?limit=${limit}&offset=${offset}`, {
    method: "GET",
  });
}

export interface AdminChildDetail {
  id: string;
  name: string;
  grade: number;
  helperId: string;
  stats: {
    streakCount: number;
    spentStars: number;
    totalAnswered: number;
    totalCorrect: number;
    timeSpentSec: number;
    lastActiveDate: string | null;
  };
  progress: { taskId: string; correct: boolean }[];
}

export function getAdminUserDetail(userId: string) {
  return request<{ email: string; children: AdminChildDetail[] }>(
    `/admin/users/${userId}/detail`,
    { method: "GET" },
  );
}

export function adminGrantPremium(userId: string, days?: number) {
  return request<{ premium: boolean; until: string }>(
    `/admin/users/${userId}/grant-premium`,
    { method: "POST", body: JSON.stringify(days ? { days } : {}) },
  );
}

export function adminResetPassword(userId: string) {
  return request<{ password: string }>(
    `/admin/users/${userId}/reset-password`,
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function adminDeleteUser(userId: string) {
  return request<{ deleted: boolean }>(`/admin/users/${userId}`, {
    method: "DELETE",
  });
}

export function syncState(childId: string, snapshot: SyncSnapshot) {
  return request<ServerState>(`/children/${childId}/sync`, {
    method: "POST",
    body: JSON.stringify(snapshot),
  });
}

// Смена тарифа Месяц → Год. GET — точный расчёт Paddle (без списания), POST — подтверждение.
// Суммы — в минорных единицах валюты (строка, как отдаёт Paddle: "1250" = 12,50).
export type PlanChangeInfo =
  | { eligible: false; reason: "unavailable" | "not_monthly" | "not_active" | "scheduled_change" }
  | { eligible: true; chargeNow: string | null; credit: string | null; currency: string; nextBilledAt: string | null };

export function getPlanChangePreview() {
  return request<PlanChangeInfo>("/billing/plan-change");
}

export function confirmPlanChange() {
  return request<{ ok: boolean; plan: "annual"; until: string | null }>("/billing/plan-change", { method: "POST" });
}
