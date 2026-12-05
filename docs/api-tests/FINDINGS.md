# API tests — findings (2026-12-04)

Тесты добавлены без правок рабочего кода. Ниже — баги/неудобства и пробелы, которые мешали полному покрытию или видны из кода.

## Не удалось покрыть «как в ТЗ» без правки кода

1. **`children` — нет update**  
   `ChildrenService` / `ChildrenController` умеют только `list` / `create` / `remove`. Метода обновления профиля ребёнка нет → пункт «обновление» из ТЗ не применим. Файл: `apps/api/src/children/children.service.ts`.

2. **`children` — нет лимита числа профилей**  
   `create()` пишет в Prisma без проверки квоты. Тест «лимиты» добавить нельзя без изменения сервиса. Файл: `apps/api/src/children/children.service.ts` (~стр. 16–19).

3. **`progress` — верхних границ звёзд/уровней в сервисе нет**  
   Zod (`statsSchema`) режет только `min(0)`; `mergeStats` берёт `Math.max`. Верхнего clamp (например max stars) в `ProgressService` нет — покрыли монотонность max и отказ pipe на отрицательные значения. Файл: `apps/api/src/progress/progress.service.ts` (`mergeStats`), `apps/api/src/progress/dto.ts`.

4. **`common/*` — один файл**  
   В `apps/api/src/common/` только `zod-validation.pipe.ts`. Отдельных валидаторов-классов нет; схемы лежат рядом с DTO. Покрыт pipe на схемах auth/children/progress/billing.

5. **Проверка подписи вебхука не экспортирована**  
   `verifySignature` в `paddle-webhook.controller.ts` — локальная функция. Тестировали через `PaddleWebhookController.handle` (мок `BillingService`), без рефакторинга экспорта.

## Уже было покрыто (не дублировали)

- Чужой `price_id` вебхука → игнор (`billing.service.spec.ts`, блок «принадлежность события»).
- `entitlement` для admin (`billing.service.spec.ts`, `entitlement()`).

## Замечания по удобству тестирования (не баги прод-поведения)

- `AuthService` читает секреты JWT из `process.env` в полях класса при создании — для тестов достаточно дефолтов `dev-access`.
- `issueTokens` / refresh завязаны на `Date.now()` — в auth-спеках зафиксировали время через `vi.setSystemTime`.
- Идемпотентность прогресса завязана на Prisma `upsert` + `$transaction`: мок должен реально выполнять ops, иначе OR-merge не проверяется.
