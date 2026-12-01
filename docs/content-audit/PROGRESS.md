# Content audit progress — 2026-11-30

Branch: `content-audit-2026-11-30`  
Report: `docs/content-audit-2026-11-30.md`

| # | Batch | Status | Date |
|---|-------|--------|------|
| а | Инварианты автоматически по всем заданиям | ✅ | 2026-11-30 |
| б | `generated.ts` (шаблоны + независимый пересчёт) | ✅ | 2026-11-30 |
| в1 | Математика классы 0–4 (`tasks.ts`, `fill*.ts`, `ramp.ts`) | ✅ | 2026-11-30 |
| в2 | Математика классы 5–7 (`fill*.ts`, `higher.ts`) | ✅ | 2026-11-30 |
| в3 | Математика классы 8–11 (`fill*.ts`, `higher.ts`, `stars.ts`) | ✅ | 2026-11-30 |
| г | Логика | ✅ | 2026-11-30 |
| д | Чтение (RU и KY отдельно) | ✅ | 2026-11-30 |
| е | Окружающий мир / география / биология / физика / химия / олимпиада | ✅ | 2026-11-30 |
| ж | `explainers.ts` (все темы) | ✅ | 2026-11-30 |
| з | `tests.ts` — 14 тестов (банк глазами + 200× generate) | ✅ | 2026-11-30 |
| и | `career.ts` | ✅ | 2026-11-30 |
| к | Игры и `WorksheetMaker` | ✅ | 2026-11-30 |
| л | `articles.ts` (36 статей) | ✅ | 2026-11-30 |
| м | `topics.ts` и `library.ts` | ✅ | 2026-11-30 |

Легенда: ⬜ не начато · 🔄 в работе · ✅ готово

### Инструменты партии з

`docs/content-audit/tools/check-tests.ts` — 14 × 200 `generate()`; soft-flag дублей формульных промптов.  
Запуск: `cd packages/shared && npx vitest run --config ../../docs/content-audit/tools/vitest.audit.config.mjs ../../docs/content-audit/tools/check-tests.ts`
