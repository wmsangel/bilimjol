# HANDOFF — bilimjol.com (обновлено 04.12.2026)

Новая сессия: прочитай этот файл, `CLAUDE.md` (корень и `apps/web/AGENTS.md`), `research/ROADMAP.md`. Секретов здесь нет.

## 1. Что за проект
Детский образовательный сайт bilimjol.com (RU + KY, классы 0–11, программа КР), цель — деньги от подписки Premium
при органическом трафике (SEO, поиск сторов; рекламы нет). Сильная сторона владельца — скорость производства,
слабая — продажи и продвижение. Владелец: ИП Кыргызстана (реквизиты — в `~/.claude/CLAUDE.md`, не копировать сюда).

- Веб: `apps/web` — Next.js 16 на Cloudflare Workers через `@opennextjs/cloudflare`.
- API: `apps/api` — NestJS + Prisma на Railway (автодеплой по пушу в `main`).
- Контент: `packages/shared/src/content` (1309 заданий, 98 тем, 14 тестов-тренажёров, 36 статей, RU+KY).
- Подписка: Paddle Billing (live), общий Paddle-аккаунт сети (в чеке продавец «OCRSNIP»).
- Соцсети: `social/` (рилсы, слайды, Telegram-доставка). Instagram @bilimjol.

## 2. Текущее состояние (03.12)
- Пейвол: бесплатны первые 8 заданий каждой темы (784 бесплатных / 525 по подписке), правило в `tasks.ts`
  (`FREE_TASKS_PER_TOPIC`), поле `free` у заданий игнорируется. Предмет и класс задания = предмету/классу темы
  (тест `paywall.test.ts`). Перенос заданий по темам — карта `RETOPIC` в `tasks.ts`.
- Подписка: гостевой чекаут (409 «email уже есть» → кнопка «Войти и вернуться к оплате»), возобновление отменённой,
  смена Месяц → Год в `/billing` (preview Paddle → подтверждение; живой проверки на реальной подписке не было),
  quantity цены ограничен 1 (проверено 02.12: переключателя нет).
- Маячок событий `b.izntools.com` починен 02.12 (CSP блокировал). События: GA4 + `iznTrack`, без ПДн.
- «О проекте»: создатель Игорь Загородный, JSON-LD Organization с founder и sameAs (только Instagram), подпись в подвале.
- Аудит контента Cursor слит 01.12, решения владельца внедрены (см. `docs/content-audit-2026-11-30.md`).
- Рилсы с ведущим: Лисёнок/Робот (`social/scripts/host-reels2.mjs`, `HOST-REELS.md`). Итоги 03.12: просмотры 121/117/58 против квизов 137–170, роста нет, судим 07.12 (`0mx76at3d3`).
- SEO 04.12: техника чистая, не в индексе ~20% (RU 25, KY 24 из 124) из-за обнаружения; подвалы получили прямые ссылки (Version 65f68976). Проверка индексации 09.12 (`0mweiaw4y9`).
- Промокод: скидки IGKG1/IGRU1 созданы в Paddle (100%, 1 период, только месячная, лимит 100, до 31.01.2027); ссылка `/subscribe?promo=IGKG1`, событие `promo_applied{source}`; проверено без покупки (`0mx5nnjcq4`, 07.12: рилсы с кодом).
- Гардероб: набор «Новогодний» (колпак, свитер, шарф) выкачен 03.12 (`characterArt.ts`, Version 1c1dda46).

## 3. Что в работе и на какие даты (CRM id — первые 10 знаков)
- 07.12 итоги формата рилсов №2 `0mx76at3d3` (просмотры против квизов ~185; от них зависят 3D-ведущие).
- 07.12: промокод `0mx5nnjcq4` (скидку создаёт владелец, `docs/PROMO-SETUP.md`); рабочая тетрадь 5 кл. `0mx8feavwb` (вопрос владельцу).
- 09.12: индексация `0mweiaw4y9`; 3D-ведущие, прототипы `0mx5nrlusf` (three.js, образец `~/Desktop/youtube_pipeline/vendor/cinecode/scripts/capture.mjs`); олимпиадный блок `0mvatg0kt0`; тонкие tests/games `0mweiaxg6d`.
- 09.12: таблица Менделеева `0mx8tl24hd` (интерактивная, RU/KY, игра, SEO-посадочная; данные IUPAC + тесты). После выхода — завести строку плана «неделя рилсов и постов под таблицу» (анонс, элемент дня, «найди элемент», ведущие, CTA).
- 11.12: админ-статистика v2 `0mwrebbk3b`.
- 06.12: замер воронки №2 `0mx1d7epv8`; IELTS-спрос `0mwgpniu3d`; KY-словари (владелец) `0mvas0iuk0`; математика 3 кл. `0mwbme9no5`.
- 07.12 соцсерия `0mwre89wc3`, статьи `0mvas0iuqc`; 08.12 рассылка MailerLite `0mwred7kwf` (порог N=50);
  09.12 тонкие tests/games/articles `0mweiaxg6d`; 11.12 логика 10–11, визуал на мобильных; 13.12 IndexNow, Telegram Stars;
  14.12 вход через Google `0mx4e0amyf`; 21.12 проверка ответа Google AI Mode про создателя `0mx3fxxmwa`.
- 01.03.2027: упор на подготовку к ОРТ (рилсы, посты, сайт) `0mx7azdf7c`.
- **Рабочая папка для main: `/Users/igorzagorodnyi/Sites/izn.study-work`** (worktree main). Папки `izn.study` и `izn.study-pl` занимает Cursor (ветки explain-drafts и programs-languages-inline): в них ничего не коммитить и ветки не переключать, пока Cursor работает. ux-audit запускать в izn.study только после explain-drafts.
- Приёмка Cursor 05.12: elements-data, api-tests, e2e-smoke приняты; programs-languages принята технически, нужен второй заход (`cursor-prompts-2026-12-05-bilimjol-inline-texts.md`); слияния только по «да» владельца.
- Пилот «сначала объяснение»: `docs/EXPLAIN-PILOT.md` (8 тем), промт `cursor-prompts-2026-12-05-bilimjol-explain-drafts.md`, дальше интерфейс `0mx9ud2olc` (09.12).
- Страны и языки: план `docs/COUNTRIES-PLAN.md` (КР/КЗ/БЕЛ × язык × класс, первая — Казахстан) на проверке у владельца; Cursor работает в ветке `programs-languages` только после его «да»; я только проверяю и отчитываюсь, В main не пушить и не выкатывать без прямого «да» владельца (preview не на прод). Промт: `~/Sites/cursor-prompts-2026-12-04-bilimjol-languages.md`.
- Промты для Cursor (владелец запускает сам; ветка без деплоя/мержа, я проверяю): `~/Sites/cursor-prompts-2026-12-04-bilimjol-{languages,elements-data,api-tests,e2e-smoke}.md`; ветки programs-languages, elements-data, api-tests, e2e-smoke. Страна — настройка по умолчанию, не замок (план `docs/COUNTRIES-PLAN.md`, источники программ в разделе 10).
- Идеи владельца без срока (04.12): библиотека в меню ЛК + «книга прочитана» `0mx8tuhnwe` (~1 день); публичная страница ребёнка + картинка «поделиться» `0mx8tui32c` (2–3 дня, opt-in, ник, noindex, отзыв ссылки). Очередь: после Менделеева и стран.
- Идеи без срока: пиксельный 2D-городок (Godot + SpriteCook), см. `research/IDEAS.md`.

## 4. Открытые решения / ждут владельца
- Одобрение формата рилсов с ведущим (итоги 03.12) и автопостинг Reels (сейчас выкладывает владелец вручную из Telegram).
- Кабинет Paddle: сделано (quantity 1). Скидка/промокод — создаёт владелец (route подготовить 04.12).
- Ручной GSC «Request indexing»: `/ru/gotovnost-k-shkole`, `/ky/articles/kak-vyuchit-stihotvorenie`.
- Носитель кыргызского: `docs/content-audit-native-check-2026-12-01.md` (13 пунктов).
- Факты по учебнику КР: Иссык-Куль «второе по величине горное озеро»; число материков принято 6 (школьная модель СНГ).
- Публичного Telegram-канала проекта нет; в `sameAs` только Instagram. Бот `@bilimjol_bot` — служебный, не переименовывать.

## 5. Где что лежит
- План: `research/ROADMAP.md` (Очередь / Сделано / Заметки, метки `<!-- crm:ID -->`), идеи: `research/IDEAS.md`,
  монетизация: `research/MONETIZATION*`. Дашборд-артефакт плана обновляется из ROADMAP.
- Биллинг: `apps/api/src/billing/` (`billing.service.ts`, `paddle-api.ts`, спеки), веб: `apps/web/src/components/{SubscribePlans,Billing,PlanChangeCard}.tsx`,
  `src/lib/{paddle,resume,pricing,premiumStats}.ts`, страница `app/[lang]/subscribe/page.tsx`.
- Контент и тесты: `packages/shared/src/content/*` (генераторы `generated.ts`, `fill*.ts`, `higher.ts`, `tests.ts`, `explainers.ts`).
- Аналитика: `apps/web/src/lib/gtm.ts` (`sendGa4Event`, `pushEvent`, маячок), CSP — `apps/web/next.config.ts`.
- Соцсети: `social/` (`AUTOPOST.md`, `INTRO-SERIES.md`, `HOST-REELS.md`, `scripts/*`, `assets/hosts/*.svg`, `.telegram.json` — не в git).
- Память проекта (Claude): `~/.claude/projects/-Users-igorzagorodnyi-Sites-izn-study/memory/` (индекс MEMORY.md).
- Данные SEO/GA4/GSC/Bing и CRM-скрипты: `~/Sites/izn.project.stats/` (`crm_push.py` task/due/note/done/list, `crm_plan_audit.py`),
  БД `~/.config/seo-stats/stats.db` (таблицы ga4_*, gsc_*, beacon_events_daily, social_daily).
- Диспетчер: сессия «📡 Диспетчер [MY]», id `local_8d0f53ce-ddea-4fd3-a2b5-45a4263c8461`; отчёты — SendMessage ему.

## 6. Как деплоить и проверять
- Веб: `cd apps/web && npm run cf:deploy` (Node 22 зашит в скрипт). Сначала `npm run build > /tmp/build.log 2>&1; echo $?` — только по коду возврата.
- API: пуш в `main` → Railway. Проверка: `curl .../billing/plan-change` без токена → 401 (маршрут есть); `/health` → ok.
- Тесты: `cd packages/shared && npx vitest run`; `cd apps/api && npx vitest run`; `cd apps/web && npx tsc --noEmit && npx vitest run`.
- На проде проверять curl с cache-bust (`?c=$RANDOM`); после выкатки один узел может минуту отдавать старую страницу.
- Скриншоты прода — headless Chrome из кэша Playwright (UA iPhone, 390px ×2); ffmpeg 9.1 (после `brew reinstall`).

## 6а. Чек-лист релиза
См. `CLAUDE.md` в корне. Главное правило владельца 05.12: после каждого деплоя нововведения — запись в контент-план IG (рилс + пост + сторис): что нового, скриншот/запись экрана, текст RU+KY, ссылка с UTM; ближайшие: библиотека в ЛК, объяснения, страны.

## 7. Грабли и запреты
- **Git и Cursor:** основная папка `izn.study` — только `main`; ветки Cursor живут в отдельных worktree (`izn.study-pl` и др.). 05.12 мой `git add -A` в папке на ветке Cursor захватил его незакоммиченные файлы (types.ts, i18n.ts) и они попали в main; исправлено коммитом. Перед коммитом всегда `git status` и добавлять файлы поимённо; не коммитить из папки, где работает Cursor.
- Один веб-деплой за ход, пуши пачкой (память `deploy-discipline`); пуш в свой `main` при зелёных тестах разрешён, force-push и удаление веток — только с вопросом.
- Не вводить пароли/платёжные данные, не создавать аккаунты и не покупать; чекаут проверять через оверлей Paddle без ввода email.
- Instagram: в Chrome владельца личный аккаунт, не @bilimjol — публиковать нельзя (ABORT-гейт AUTOPOST), аккаунты не переключать.
- Paddle: ключ только в Railway env; sandbox не заводить (решение владельца); цена без переключателя количества.
- AdSense не ставить (детский сайт). Рекламы и платного продвижения нет.
- В Telegram владельцу отправлять через `social/.telegram.json` (ops-бот); при таймауте — `node --dns-result-order=ipv4first`.
- Вопросы владельцу: если ход начат диспетчером — только блоком «ВОПРОСЫ» в сообщении ему (AskUserQuestion не вызывать).
- Новая задача = CRM `task` + отдельной командой `due` + строка в ROADMAP с меткой `crm`; сроки только на дни ритма группы A (пн/ср/пт/вс).
- Данные событий без ПДн (никаких email, id пользователя, текста поиска). Каждый новый инструмент — с событиями и SEO-посадочной.
- CRM иногда отдаёт таймаут чтения — повторить по id из ROADMAP; `list` по префиксу может не находить задачи.
- Контент: `id` заданий не менять (по ним прогресс детей); правки контента — тест `paywall.test.ts` должен остаться зелёным.

## 8. Что я не доделал / стоит проверить
- Смена тарифа Месяц → Год не проверена на реальной подписке (нужна активная месячная); при первой жизни — смотреть логи Railway `[paddle]`.
- Рилсы: звук и озвучку не слушал, только кадры; автопостинг Reels не реализован.
- Сверка план ↔ CRM по bilimjol показала 1 расхождение «CRM → нет в плане», какое — не выяснено (`crm_plan_audit.py`).
- Контентная страница дня и `/seo`-аудит давно не делались (дни уходили на деньги).
