"use client";

import { sendGa4Event } from "@/lib/gtm";
import type { Locale } from "@izn-study/shared";

// Блок «Создатель и официальные ссылки» на странице «О проекте». Имя и город —
// без адреса и контактов. Клики по соцсетям — cta_click{placement}.
export function AboutFounder({ lang, instagram }: { lang: Locale; instagram: string }) {
  const ky = lang === "ky";
  const t = (ru: string, kyText: string) => (ky ? kyText : ru);
  const link = "font-bold text-[#6d5cf7] hover:underline";
  return (
    <section className="mt-10 rounded-[22px] bg-white p-6 shadow-[0_8px_24px_rgba(25,21,57,.06)]">
      <h2 className="font-display text-xl font-bold">{t("Кто создал Bilimjol", "Bilimjol'ду ким жараткан")}</h2>
      <p className="mt-2 text-[#5c5880]">
        {t(
          "Bilimjol создал Игорь Загородный (Igor Zagorodnyi) — разработчик из Бишкека. Проект запущен в 2026 году: бесплатные задания по математике и другим предметам для школьников Кыргызстана на русском и кыргызском языках.",
          "Bilimjol'ду Бишкектеги иштеп чыгуучу Игорь Загородный (Igor Zagorodnyi) жараткан. Долбоор 2026-жылы ишке киргизилген: Кыргызстандын окуучулары үчүн орус жана кыргыз тилдериндеги математика жана башка предметтер боюнча акысыз тапшырмалар.",
        )}
      </p>
      <h3 className="mt-5 font-display text-lg font-bold">{t("Официальные ссылки проекта", "Долбоордун расмий шилтемелери")}</h3>
      <ul className="mt-2 space-y-1.5">
        <li>
          <a href="https://bilimjol.com" className={link}>bilimjol.com</a>
          <span className="text-[#5c5880]"> — {t("сайт", "сайт")}</span>
        </li>
        <li>
          <a
            href={instagram}
            target="_blank"
            rel="noopener"
            onClick={() => sendGa4Event("cta_click", { placement: "about-instagram" })}
            className={link}
          >
            Instagram @bilimjol
          </a>
        </li>
      </ul>
    </section>
  );
}
