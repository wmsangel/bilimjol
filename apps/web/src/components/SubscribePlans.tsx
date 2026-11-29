"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, getEntitlement, getSubscription, guestStart, isLoggedIn, loadAuth } from "@/lib/api";
import { resumeSubscriptionFlow } from "@/lib/resume";
import { pushEvent, sendGa4Event } from "@/lib/gtm";
import { loadLastGrade } from "@/lib/prefs";
import { PADDLE_PLANS, openPaddleCheckout, type PlanKey } from "@/lib/paddle";
import { approxLocal } from "@/lib/pricing";

import { ADMIN_TG } from "@/lib/contacts";
import { PLAN_EVENT } from "@/components/SubscribeCtas";

export interface SubscribeLabels {
  benefits: string[];
  planName: string;
  period: string;
  cta: string;
  ctaLogin: string;
  emailHint: string;
  activeTitle: string;
  activeUntil: string;
  successTitle: string;
  successText: string;
  goPlay: string;
  note: string;
}

type Status = "loading" | "guest" | "available" | "active";

// Праздничные частицы (позиция/скорость/задержка заданы статично, чтобы не
// дёргать Math.random на каждый рендер и не расходиться SSR/CSR).
const CONFETTI = [
  { emoji: "🎉", left: "8%", dur: 2.6, delay: 0 },
  { emoji: "⭐", left: "20%", dur: 3.1, delay: 0.4 },
  { emoji: "✨", left: "33%", dur: 2.4, delay: 0.15 },
  { emoji: "🎊", left: "46%", dur: 2.9, delay: 0.6 },
  { emoji: "⭐", left: "58%", dur: 2.7, delay: 0.25 },
  { emoji: "✨", left: "70%", dur: 3.2, delay: 0.5 },
  { emoji: "🎉", left: "82%", dur: 2.5, delay: 0.1 },
  { emoji: "🌟", left: "92%", dur: 3.0, delay: 0.35 },
];

// Делает слово «Telegram» в тексте note кликабельной ссылкой на чат админа.
// Работает для обеих локалей — в ru/ky note есть литерал «Telegram».
function noteWithTelegram(note: string, href: string) {
  const parts = note.split("Telegram");
  if (parts.length === 1) return note;
  return (
    <>
      {parts[0]}
      <a
        href={href}
        target="_blank"
        rel="noopener"
        className="font-bold text-[#e6c079] underline underline-offset-2 transition hover:text-white"
      >
        Telegram
      </a>
      {parts.slice(1).join("Telegram")}
    </>
  );
}

function fmtDate(iso: string | null, locale: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(locale === "ky" ? "ky-KG" : "ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function SubscribePlans({
  labels,
  locale,
  loginHref,
  playHref,
}: {
  labels: SubscribeLabels;
  locale: string;
  loginHref: string;
  playHref: string;
}) {
  const [status, setStatus] = useState<Status>("loading");
  const [until, setUntil] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanKey>("monthly");
  const [paying, setPaying] = useState(false);
  const [checkoutFailed, setCheckoutFailed] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [guestError, setGuestError] = useState<string | null>(null);
  const [emailExists, setEmailExists] = useState(false);
  // Праздничный экран — только при активации ИМЕННО в этой сессии (после оплаты),
  // а не при обычном заходе на страницу с уже активной подпиской.
  const [celebrate, setCelebrate] = useState(false);
  // Премиум ещё действует, но подписка отменена и не продлится — отдельное
  // состояние: вместо «Премиум активен» показываем «Возобновить подписку».
  const [canceling, setCanceling] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [resumeError, setResumeError] = useState(false);

  const t = (ru: string, ky: string) => (locale === "ky" ? ky : ru);
  const selected = PADDLE_PLANS.find((p) => p.key === plan) ?? PADDLE_PLANS[0];

  useEffect(() => {
    const auth = loadAuth();
    setEmail(auth?.user.email ?? null);
    setUserId(auth?.user.id ?? null);
    pushEvent("view_subscribe", { grade: loadLastGrade(), lang: locale });
    sendGa4Event("tool_opened", { tool: "subscription", item: "subscription" });

    if (!isLoggedIn()) {
      setStatus("guest");
      return;
    }
    getEntitlement()
      .then((e) => {
        if (e.premium) {
          setUntil(e.until);
          setStatus("active");
          // Отменена ли подписка (доступ доживает до конца периода)?
          getSubscription()
            .then((s) => {
              if (s.hasSubscription && s.cancelAtPeriodEnd && s.managementEnabled) {
                setCanceling(true);
                if (s.plan === "annual") setPlan("annual");
              }
            })
            .catch(() => undefined);
        } else {
          setStatus("available");
        }
      })
      .catch(() => setStatus("available"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Призывы на странице («годовой — $1.33/мес» и т. п.) выбирают тариф в карточке.
  useEffect(() => {
    const onPlan = (e: Event) => {
      const p = (e as CustomEvent<string>).detail;
      if (p === "monthly" || p === "annual") setPlan(p);
    };
    window.addEventListener(PLAN_EVENT, onPlan);
    return () => window.removeEventListener(PLAN_EVENT, onPlan);
  }, []);

  // «Возобновить подписку»: сервер либо снимает запланированную отмену (без
  // платежа), либо просит открыть новый чекаут по выбранному тарифу.
  async function handleResume() {
    setResumeError(false);
    setPaying(true);
    try {
      await resumeSubscriptionFlow({
        locale,
        plan,
        source: "subscribe_page",
        onActive: () => {
          getEntitlement()
            .then((e) => {
              if (e.premium) setUntil(e.until);
            })
            .catch(() => undefined);
          setCanceling(false);
          setResumed(true);
        },
        // Подписка в Paddle оказалась закрытой: сервер выровнял доступ. Если
        // премиума больше нет — показываем обычную карточку оформления.
        onCheckoutOpened: () => {
          getEntitlement()
            .then((e) => {
              if (!e.premium) {
                setCanceling(false);
                setStatus("available");
              } else {
                setUntil(e.until);
              }
            })
            .catch(() => undefined);
        },
      });
    } catch {
      setResumeError(true);
    }
    setPaying(false);
  }

  // Вебхук Paddle может отстать на секунду-две — опрашиваем entitlement.
  async function pollEntitlement() {
    for (let i = 0; i < 8; i++) {
      try {
        const e = await getEntitlement();
        if (e.premium) {
          setUntil(e.until);
          setStatus("active");
          setCelebrate(true);
          pushEvent("subscribe_success", {
            plan: selected.key,
            price: selected.key === "annual" ? 15.99 : 1.99,
            currency: "USD",
          });
          return;
        }
      } catch {
        /* ignore */
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  async function startCheckout() {
    setCheckoutFailed(false);
    setPaying(true);
    pushEvent("subscribe_click", {
      grade: loadLastGrade(),
      plan: selected.key,
      price: selected.key === "annual" ? 15.99 : 1.99,
      currency: "USD",
      source: "subscribe_page",
    });
    try {
      await openPaddleCheckout({
        priceId: selected.priceId,
        userId: userId ?? undefined,
        email: email ?? undefined,
        locale,
        onComplete: () => pollEntitlement(),
      });
      // Оверлей Paddle открылся — отдельное событие воронки (checkout_open),
      // чтобы видеть, сколько доходит до самой оплаты (а не только клика).
      sendGa4Event("checkout_open", { plan: selected.key, source: "subscribe_page" });
    } catch {
      setCheckoutFailed(true);
      sendGa4Event("checkout_error", { plan: selected.key, source: "subscribe_page" });
    }
    setPaying(false);
  }

  // Гостевой путь: оплата без обязательной регистрации. По одному email создаём
  // беспарольный аккаунт (и логинимся), затем открываем обычный чекаут. Доступ —
  // сразу на этом устройстве; ссылку «задать пароль» присылаем письмом.
  async function handleGuestPay() {
    const em = guestEmail.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
      setGuestError(t("Введите корректный email", "Туура email жазыңыз"));
      return;
    }
    setGuestError(null);
    setCheckoutFailed(false);
    setPaying(true);
    pushEvent("subscribe_click", {
      grade: loadLastGrade(),
      plan: selected.key,
      price: selected.key === "annual" ? 15.99 : 1.99,
      currency: "USD",
      source: "subscribe_guest",
    });
    try {
      const auth = await guestStart(em, locale);
      setUserId(auth.user.id);
      setEmail(auth.user.email);
      // Аккаунт создан и залогинен — дальше ведём себя как обычный пользователь.
      setStatus("available");
      await openPaddleCheckout({
        priceId: selected.priceId,
        userId: auth.user.id,
        email: auth.user.email,
        locale,
        onComplete: () => pollEntitlement(),
      });
      sendGa4Event("checkout_open", { plan: selected.key, source: "subscribe_guest" });
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Email уже зарегистрирован: раньше человек просто уходил без единого
        // события. Фиксируем причину и ведём во вход с возвратом к оплате.
        sendGa4Event("checkout_error", { plan: selected.key, source: "subscribe_guest", reason: "email_exists" });
        setEmailExists(true);
        setGuestError(
          t(
            "У этого email уже есть аккаунт — войдите.",
            "Бул email'де аккаунт бар — кириңиз.",
          ),
        );
      } else {
        setCheckoutFailed(true);
        sendGa4Event("checkout_error", {
          plan: selected.key,
          source: "subscribe_guest",
          reason: e instanceof ApiError ? `api_${e.status}` : "paddle_or_network",
        });
        setGuestError(
          t("Не удалось начать оплату", "Төлөмдү баштоо мүмкүн болбоду"),
        );
      }
    }
    setPaying(false);
  }

  const primaryBtn =
    "flex w-full items-center justify-center gap-2 rounded-full bg-[#6d5cf7] px-6 py-4 text-center text-lg font-extrabold text-white shadow-[0_0_0_3px_#e6c079] transition hover:-translate-y-0.5 active:scale-[.99] disabled:cursor-wait disabled:opacity-60 disabled:hover:translate-y-0";

  return (
    <div className="relative overflow-hidden rounded-[32px] bg-[#191539] p-8 font-sans text-white shadow-[0_30px_60px_rgba(25,21,57,.3)]">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#6d5cf7] opacity-45 blur-[60px]" />

      {/* Бейдж + переключатель тарифа + цена */}
      <div className="relative">
        <span className="inline-block rounded-full bg-[#e6c079] px-3 py-1 text-[13px] font-extrabold text-[#191539]">
          ⭐ {labels.planName}
        </span>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-white/[.08] p-1">
          {PADDLE_PLANS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPlan(p.key)}
              className={
                "rounded-xl py-2.5 text-sm font-extrabold transition " +
                (plan === p.key ? "bg-white text-[#191539]" : "text-[#d9d5f5]")
              }
            >
              {p.key === "monthly" ? t("Месяц", "Ай") : t("Год", "Жыл")}
              {p.save && <span className="ml-1 text-[#c9a04f]">{p.save}</span>}
            </button>
          ))}
        </div>

        <div className="mt-4 flex items-baseline gap-2">
          <span className="font-display text-5xl font-bold tracking-tight text-[#e6c079]">
            {selected.price}
          </span>
          <span className="text-lg text-[#d9d5f5]">
            / {selected.per[locale === "ky" ? "ky" : "ru"]}
          </span>
        </div>
        <div className="mt-1 text-sm text-[#b9b3e6]">
          {approxLocal(plan)} · {t("примерно", "болжолдуу")}
        </div>
        {plan === "annual" ? (
          <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#e6c079]/20 px-3.5 py-1.5 text-sm font-extrabold text-[#e6c079]">
            🎁 {t("≈ $1.33 в месяц · дешевле на 33%", "≈ айына $1.33 · 33% арзаныраак")}
          </div>
        ) : (
          <div className="mt-3 text-sm font-semibold text-[#b9b3e6]">
            {t("На годовом — дешевле на 33% ($1.33/мес)", "Жылдыкта — 33% арзаныраак ($1.33/ай)")}
          </div>
        )}
      </div>

      {/* Действие */}
      <div className="relative mt-7">
        {status === "loading" && (
          <div className="h-14 w-full animate-pulse rounded-full bg-white/10" />
        )}

        {status === "guest" && (
          <div>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={guestEmail}
              onChange={(e) => {
                setGuestEmail(e.target.value);
                if (guestError) setGuestError(null);
                if (emailExists) setEmailExists(false);
              }}
              placeholder={t("Ваш email", "Сиздин email")}
              className="mb-3 w-full rounded-full border border-white/15 bg-white/[.06] px-5 py-3.5 text-base text-white outline-none placeholder:text-[#9a96c8] focus:border-[#e6c079]"
            />
            <button onClick={handleGuestPay} disabled={paying} className={primaryBtn}>
              {paying
                ? t("Открываем оплату…", "Төлөм ачылууда…")
                : t("Оформить подписку", "Жазылууну тариздөө")}
            </button>
            {guestError && (
              <p className="mt-2 text-center text-sm font-semibold text-[#f3a9a9]">
                {guestError}
              </p>
            )}
            {emailExists && (
              <Link
                href={`${loginHref}?next=${encodeURIComponent(`/${locale}/subscribe`)}`}
                onClick={() => sendGa4Event("cta_click", { placement: "subscribe-login-existing", item: "login" })}
                className="mt-2 flex w-full items-center justify-center rounded-full border-2 border-[#e6c079] px-6 py-3 text-base font-extrabold text-[#e6c079] transition hover:bg-white/10"
              >
                {t("Войти и вернуться к оплате", "Кирип, төлөмгө кайтуу")}
              </Link>
            )}
            <p className="mt-3 text-center text-sm text-[#b9b3e6]">
              {t(
                "Оплата без регистрации — аккаунт создадим по вашему email.",
                "Катталуусуз төлөм — аккаунтту email боюнча түзөбүз.",
              )}
            </p>
            <Link
              href={loginHref}
              className="mt-2 block text-center text-sm font-semibold text-[#b9b3e6] transition hover:text-white"
            >
              {t("Уже есть аккаунт? Войти", "Аккаунтуңуз барбы? Кирүү")}
            </Link>
          </div>
        )}

        {status === "available" && (
          <>
            <button onClick={startCheckout} disabled={paying} className={primaryBtn}>
              {paying
                ? t("Открываем оплату…", "Төлөм ачылууда…")
                : t("Оформить подписку", "Жазылууну тариздөө")}
            </button>
            <a
              href={ADMIN_TG}
              target="_blank"
              rel="noopener"
              onClick={() =>
                pushEvent("subscribe_click", {
                  plan: selected.key,
                  source: "subscribe_admin_fallback",
                })
              }
              className="mt-3 block text-center text-sm font-semibold text-[#b9b3e6] transition hover:text-white"
            >
              {checkoutFailed
                ? t(
                    "Оплата недоступна — напишите администратору",
                    "Төлөм жеткиликсиз — администраторго жазыңыз",
                  )
                : t(
                    "Не получается оплатить? Напишите администратору",
                    "Төлөй албай жатасызбы? Администраторго жазыңыз",
                  )}
            </a>
          </>
        )}

        {status === "active" && !celebrate && canceling && (
          <div>
            <div className="rounded-2xl bg-white/[.08] px-5 py-4 text-center ring-1 ring-[#e6c079]/40">
              <div className="font-bold text-[#e6c079]">
                {t("Подписка отменена и не продлится", "Жазылуу жокко чыгарылды жана узартылбайт")}
              </div>
              <div className="mt-0.5 text-sm text-[#d9d5f5]">
                {t("Доступ действует до", "Жеткиликтүүлүк")} {fmtDate(until, locale)}
                {locale === "ky" ? " чейин" : ""}
              </div>
            </div>
            <button onClick={handleResume} disabled={paying} className={primaryBtn + " mt-3"}>
              {paying
                ? t("Возобновляем…", "Калыбына келтирилүүдө…")
                : t("Возобновить подписку", "Жазылууну калыбына келтирүү")}
            </button>
            <p className="mt-3 text-center text-sm text-[#b9b3e6]">
              {t(
                "Если отмена ещё не вступила в силу — подписка просто продолжится, списание пройдёт в обычную дату. Иначе откроется оплата по выбранному тарифу.",
                "Эгер токтотуу али күчүнө кире элек болсо — жазылуу жөн эле улантылат, төлөм кадимки күнү алынат. Болбосо тандалган тариф боюнча төлөм ачылат.",
              )}
            </p>
            {resumeError && (
              <p className="mt-2 text-center text-sm font-semibold text-[#f3a9a9]">
                {t("Не удалось возобновить.", "Калыбына келтирүү болбоду.")}{" "}
                <a href={ADMIN_TG} target="_blank" rel="noopener" className="underline">
                  {t("Напишите нам в Telegram", "Telegram'га жазыңыз")}
                </a>
              </p>
            )}
          </div>
        )}

        {status === "active" && !celebrate && !canceling && (
          <div>
            <div className="rounded-2xl bg-[#e6c079] px-6 py-4 text-center font-bold text-[#191539]">
              ⭐ {resumed ? t("Подписка возобновлена", "Жазылуу калыбына келтирилди") : labels.activeTitle}
              <div className="mt-0.5 text-sm font-semibold">
                {labels.activeUntil.replace("{date}", fmtDate(until, locale))}
              </div>
            </div>
            <Link
              href={`/${locale}/billing`}
              className="mt-3 block text-center text-sm font-semibold text-[#b9b3e6] transition hover:text-white"
            >
              {t("Управлять подпиской →", "Жазылууну башкаруу →")}
            </Link>
          </div>
        )}

        {status === "active" && celebrate && (
          <div className="animate-[pop_.45s_cubic-bezier(.2,.9,.3,1.4)] rounded-2xl bg-white/[.06] px-6 py-7 text-center ring-1 ring-[#e6c079]/40">
            <div className="mx-auto mb-2 text-5xl">🎉</div>
            <div className="text-xl font-extrabold text-[#e6c079]">
              {labels.successTitle}
            </div>
            <p className="mt-1.5 text-sm text-[#d9d5f5]">{labels.successText}</p>
            <div className="mt-1 text-xs font-semibold text-[#b9b3e6]">
              {labels.activeUntil.replace("{date}", fmtDate(until, locale))}
            </div>
            <Link
              href={playHref}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#6d5cf7] px-6 py-3.5 text-base font-extrabold text-white shadow-[0_0_0_3px_#e6c079] transition hover:-translate-y-0.5 active:scale-[.99]"
            >
              {labels.goPlay} →
            </Link>
          </div>
        )}
      </div>

      {/* Конфетти — только на праздничном экране после оплаты. */}
      {status === "active" && celebrate && (
        <>
          <style>{`
            @keyframes pop { 0%{transform:scale(.8);opacity:0} 100%{transform:scale(1);opacity:1} }
            @keyframes conf { 0%{transform:translateY(-10px) rotate(0);opacity:1} 100%{transform:translateY(320px) rotate(340deg);opacity:0} }
          `}</style>
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {CONFETTI.map((c, i) => (
              <span
                key={i}
                className="absolute top-0 text-lg"
                style={{
                  left: c.left,
                  animation: `conf ${c.dur}s linear ${c.delay}s infinite`,
                }}
              >
                {c.emoji}
              </span>
            ))}
          </div>
        </>
      )}

      {/* Блок доверия — пока подписка не активна. Главное для КГ-аудитории:
          оплата по QR через Telegram (карты КГ часто не проходят в Paddle). */}
      {(status !== "active" || canceling) && (
        <ul className="relative mt-6 space-y-2.5 border-t border-white/10 pt-5 text-sm text-[#d9d5f5]">
          <li className="flex items-start gap-2.5">
            <span className="flex-none">🇰🇬</span>
            <span>
              {t("Оплата из Кыргызстана", "Кыргызстандан төлөм")} —{" "}
              {t("по QR-коду:", "QR-код менен:")}{" "}
              <a
                href={ADMIN_TG}
                target="_blank"
                rel="noopener"
                onClick={() => sendGa4Event("qr_contact_click", { source: "subscribe_trust" })}
                className="font-bold text-[#e6c079] underline underline-offset-2 transition hover:text-white"
              >
                {t("напишите нам в Telegram", "Telegram'га жазыңыз")}
              </a>
              .
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex-none">🔄</span>
            <span>
              {t("Отменить можно в любой момент в ", "Каалаган убакта ")}
              <Link
                href={`/${locale}/billing`}
                className="font-bold text-[#e6c079] underline underline-offset-2 transition hover:text-white"
              >
                {t("личном кабинете", "жеке кабинеттен")}
              </Link>
              {t(" — без звонков и писем.", " токтотсо болот — чалуусуз, катсыз.")}
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex-none">🔒</span>
            <span>{t("Безопасная оплата через Paddle — данные карты не храним.", "Paddle аркылуу коопсуз төлөм — картанын маалыматын сактабайбыз.")}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex-none">↩️</span>
            <span>{t("7 дней на возврат — вернём деньги, если не подошло.", "Кайтарууга 7 күн — туура келбесе, акчаны кайтарабыз.")}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex-none">🧾</span>
            <span>
              {t(
                "В чеке продавцом будет указан Paddle (OCRSNIP) — это наш платёжный партнёр, через него оплату принимают все сайты нашей студии.",
                "Чекте сатуучу катары Paddle (OCRSNIP) көрсөтүлөт — бул биздин төлөм өнөгөбүз, ал аркылуу студиябыздын бардык сайттары төлөм кабыл алат.",
              )}
            </span>
          </li>
        </ul>
      )}

      <p className="relative mt-5 text-center text-sm text-[#b9b3e6]">
        {noteWithTelegram(labels.note, ADMIN_TG)}
      </p>
    </div>
  );
}
