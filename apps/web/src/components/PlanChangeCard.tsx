"use client";

import { useEffect, useState } from "react";
import { confirmPlanChange, getPlanChangePreview, type PlanChangeInfo } from "@/lib/api";
import { sendGa4Event } from "@/lib/gtm";
import type { Locale } from "@izn-study/shared";

// Карточка «Перейти на годовой тариф» в кабинете (активная месячная подписка).
// Показывает ТОЧНЫЙ расчёт Paddle (preview) до подтверждения; списание — только по кнопке.
// События: plan_change_view, plan_change_confirm, plan_change_done / plan_change_error{reason}.
function money(minor: string | null, currency: string, locale: Locale): string | null {
  if (minor == null) return null;
  const n = Number(minor) / 100;
  if (!Number.isFinite(n)) return null;
  try {
    return new Intl.NumberFormat(locale === "ky" ? "ru-KG" : "ru-RU", { style: "currency", currency }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

export function PlanChangeCard({ locale, onDone }: { locale: Locale; onDone: () => void }) {
  const t = (ru: string, ky: string) => (locale === "ky" ? ky : ru);
  const [info, setInfo] = useState<PlanChangeInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    getPlanChangePreview()
      .then((r) => {
        setInfo(r);
        if (r.eligible) sendGa4Event("plan_change_view", { item: "monthly_to_annual" });
      })
      .catch(() => setInfo(null));
  }, []);

  if (done) {
    return (
      <div className="mt-4 rounded-2xl bg-[#e8f8ef] px-4 py-4 text-sm font-bold text-[#1b7a48]">
        {t("Готово: теперь у вас годовой тариф.", "Даяр: эми жылдык тарифте турасыз.")}
      </div>
    );
  }
  if (!info || !info.eligible) return null;

  const charge = money(info.chargeNow, info.currency, locale);
  const credit = money(info.credit, info.currency, locale);

  async function onConfirm() {
    setBusy(true);
    setError(null);
    sendGa4Event("plan_change_confirm", { item: "monthly_to_annual" });
    try {
      await confirmPlanChange();
      sendGa4Event("plan_change_done", { item: "monthly_to_annual" });
      setDone(true);
      onDone();
    } catch {
      sendGa4Event("plan_change_error", { item: "monthly_to_annual", reason: "api" });
      setError(t("Не удалось сменить тариф. Деньги не списаны. Напишите нам.", "Тарифти алмаштыруу болбоду. Акча алынган жок. Бизге жазыңыз."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-2xl bg-[#f7f5ff] px-4 py-4 text-sm text-[#5c5880]">
      <p className="font-bold text-[#191539]">{t("Перейти на годовой тариф", "Жылдык тарифке өтүү")}</p>
      <p className="mt-1">
        {charge
          ? t(
              `Спишется сейчас: ${charge}${credit ? ` (остаток месяца ${credit} уже зачтён)` : ""}. Дальше — раз в год.`,
              `Азыр алынат: ${charge}${credit ? ` (айдын калганы ${credit} эсептелди)` : ""}. Андан ары — жылына бир жолу.`,
            )
          : t("Точную сумму покажет Paddle при подтверждении. Остаток месяца зачтётся.", "Так суммасын Paddle ырастоодо көрсөтөт. Айдын калганы эсептелет.")}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void onConfirm()}
        className="mt-3 rounded-full bg-[#6d5cf7] px-6 py-3 text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(109,92,247,.3)] transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? t("Переводим…", "Өткөрүлүүдө…") : t("Подтвердить переход на год", "Жылдыкка өтүүнү ырастоо")}
      </button>
      {error && <p className="mt-2 font-bold text-[#c2410c]">{error}</p>}
    </div>
  );
}
