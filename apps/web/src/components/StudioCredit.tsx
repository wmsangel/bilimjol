"use client";

import { sendGa4Event } from "@/lib/gtm";
import type { Locale } from "@izn-study/shared";

// Подпись создателя в подвале: «Сделано: Игорь Загородный», имя — ссылка на
// izagorodnyi.dev с rel="nofollow noopener" (сетевое решение 20.11, уточнено 30.11).
// Событие outbound_click. tone="dark" — для тёмного подвала лендинга.
export function StudioCredit({ lang, tone = "light" }: { lang: Locale; tone?: "light" | "dark" }) {
  const ky = lang === "ky";
  const base = tone === "dark" ? "text-[#8f89c0] hover:text-[#e6c079]" : "text-[#8f8aa8] hover:text-[#5c5880]";
  return (
    <span className={tone === "dark" ? "text-[#8f89c0]" : "text-[#8f8aa8]"}>
      {ky ? "Жасаган: " : "Сделано: "}
      <a
        href="https://izagorodnyi.dev"
        target="_blank"
        rel="nofollow noopener"
        onClick={() => sendGa4Event("outbound_click", { host: "izagorodnyi.dev", item: "izagorodnyi.dev" })}
        className={`font-semibold transition hover:underline ${base}`}
      >
        Игорь Загородный
      </a>
    </span>
  );
}
