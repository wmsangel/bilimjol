# Bilimjol e2e smoke

Быстрые смоук-проверки ключевых страниц против любого адреса (прод или превью ветки). Ничего не покупают и не создают аккаунтов.

## Установка

```bash
cd e2e
npm i
npx playwright install chromium
```

## Запуск

По умолчанию `BASE_URL=https://bilimjol.com`:

```bash
cd e2e && npx playwright test
```

Другой адрес:

```bash
cd e2e && BASE_URL=https://example.com npx playwright test
```

Проверка кода возврата:

```bash
cd e2e && npx playwright test > /tmp/e2e.log 2>&1; echo $?
```

Ожидается `0` (fixme-тесты не валят прогон). Если реальная проблема сайта — смотри `FINDINGS.md`; такие кейсы помечены `test.fixme`.

## Что проверяется

1. Живость страниц `/ru` и `/ky` (главная, play, games, tests, class, class/3, matematika, articles, subscribe, about, privacy, terms).
2. SEO-инварианты на 10 страницах + `robots.txt` / `sitemap.xml`.
3. Консоль: нет CSP/unhandled exceptions на главной, `/ru/subscribe`, `/ru/play`.
4. Чекаут без оплаты на `/ru/subscribe` (переключение Месяц/Год, email и CTA видны — без клика оплаты и без ввода email).
5. Игры memory / bubbles / word открываются и имеют интерактив.
6. На `/ru/play` можно открыть тему и ответить на первое задание (разбор).
7. Аналитика: грузится `b.izntools.com/b.js`, уходит `/e`, без ПДн.
8. Мобильный (iPhone 13): нет горизонтальной прокрутки на главной и `/ru/subscribe`.

Изолированный пакет: корень репозитория и код приложения не меняются.
