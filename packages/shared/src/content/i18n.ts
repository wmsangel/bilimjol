// Выбор локализованной строки с откатом на русский.
// Новые языки (kk, be, …) опциональны в LocalizedText — без них берём ru.

import type { Locale, LocalizedText } from "./types";

/** Безопасный доступ: нужный язык → ru. */
export function pick(text: LocalizedText | undefined | null, locale: Locale): string {
  if (!text) return "";
  const direct = text[locale];
  if (typeof direct === "string" && direct.length > 0) return direct;
  return text.ru ?? "";
}
