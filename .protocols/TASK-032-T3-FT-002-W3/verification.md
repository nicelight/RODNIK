# Проверка исполнителя
- go -C backend generate ./... PASS, generate-go.log.
- npm --prefix frontend run generate:api PASS, generate-api.log.
- npm --prefix frontend run build:stage PASS, build.log.
- go -C backend test -count=1 -v -run '^(TestAcceptInvitationHTTPFormat|TestInvitationAcceptanceAge|TestInvitationRevokeHTTPFormat|TestModuleImportsFT001AC013|TestRegistrationAgeHTTP|TestOlderOnSide)$' ./... PASS; compiled all Go packages, six tests executed, non-pg.log.
- npm --prefix frontend run test:smoke -- --list PASS, 23 tests in 17 files, both accept profiles; smoke-list.log. Discovery only.
- Full PostgreSQL and Playwright gates NOT RUN due known restriction; age calendar boundary has non-PG test on fixed time and HTTP integration fixture on current date, not yet executed.
- No claim-specific RED/GREEN execution and no independent verdict. Artifact files under .tasks/TASK-032-T3-FT-002-W3/.

## Независимая проверка · 2026-12-30

VERDICT: PASS

Проверены шесть AC [карточки](../../.memory-bank/tasks/TASK-032-T3-FT-002-W3.task.json) по её прямым спецификациям, плану и актуальному [handoff](handoff.md). Ревизия планирования 2. Исторического предреализационного RED нет. Ручная реализация предшествовала попытке 1, прежние ограничения запуска не дали поведенческого наблюдения, восстановление исторической версии отменено [решением владельца](../FT-002/plan.md#решение-владельца-2026-12-29).

### Основание общего прогона

У `73a1b6a8`, базы временной копии `f583fe45` и HEAD после сверки `611710e4` совпадает дерево `backend` (`59d3e6e2e656a67d66896c91868df0eb37e90068`). Сверка от `73a1b6a8` не выявила изменений в рабочем `backend`, OpenAPI, сгенерированных типах Fetch, манифесте, lockfile, `TreeInvitation.vue`, `accept-invitation.spec.ts` и `docs/design`. Новых файлов в этих исходниках нет. Переиспользованы [результаты генерации Go/sqlc и Fetch, полного Go/PostgreSQL и проверки границ модулей](../../.tasks/FT-002/final-local-checks/commands.tsv), включая [тест границ и точный возрастной порог](../../.tasks/FT-002/final-local-checks/go-test.log#L3). Браузерный результат общего прогона по карточке был 2/2, весь smoke — 20/29. Из-за текущих правок в `TelegramSignIn.vue` и `stage.ts` на актуальных файлах выполнен целевой Chromium-прогон 2/2. [Сводка общего прогона](../../.tasks/FT-002/final-local-checks/summary.md)

По [AD-006](../../.memory-bank/architecture/system-architecture.md#ad-006) и [графу](../../.memory-bank/contracts/boundary-map.md#dependency-graph) «Дерево» ведёт транзакцию, читает текущую карточку и вызывает публичные операции «Доступа». «Доступ» проверяет сеанс и приглашение, пишет членство, привязку и погашение. HTTP получает аккаунт из сеанса, а цель из серверной записи. Утверждения проверены через штатные маршруты и PostgreSQL. [Код дерева](../../backend/tree/accept_invitation.go) · [Код доступа](../../backend/access/accept_invitation.go) · [HTTP-контракт](../../.memory-bank/contracts/http-api.md#операции-с-приглашением)

### Доказательства по AC

| AC | Наблюдение |
| --- | --- |
| FT-002-AC-001 | Chromium 360×740 с touch прошёл регистрацию и принятие заполненной карточки. В 1440×900 принятие прошёл существующий аккаунт без дерева, карточка была новой. В PostgreSQL совпали исходные поля карточки. Go сверил ID, ревизии, фото, связи, журнал имени и авторов. Прежний редактор получил 403, новый владелец изменил имя с 200. Сбой на последней записи дал 503, сохранил `active` и откатил членство и привязку. После перезапуска Go штатный GET вернул прежнюю карточку, в PostgreSQL осталась одна привязка. [Go](../../backend/cmd/rodnik/accept_invitation_test.go#L117) · [Chromium](../../frontend/accept-invitation.spec.ts#L24) |
| FT-002-AC-004 | Оба свободных сеанса увидели предпросмотр с 200 и без членства. После подтверждения вторым только он получил привязку, у первого повтор дал 403. При синхронном подтверждении одной ссылки получены 200 и 403, одна привязка у победителя, у проигравшего членства нет. [Go](../../backend/cmd/rodnik/accept_invitation_test.go#L121) |
| FT-002-AC-007 | Аккаунт с деревом получил 409 `already_member`, сохранил свою привязку и оставил ссылку `active`. Свободный аккаунт принял её с 200. В новом прогоне снимки карточек, связей и истории обеих семей совпали. Две ссылки на одну карточку дали одного владельца, проигравшая ссылка осталась активной. При гонке с началом дерева подтвердилось ровно одно членство. [Go](../../backend/cmd/rodnik/accept_invitation_test.go#L186) · [Дополнение к проверке](../../.tasks/TASK-032-T3-FT-002-W3/verify-032-postgres.diff) |
| FT-002-AC-008 | Дата, установленная после предпросмотра, дала 403 за день до 14-летия. Ссылка осталась `active`, членства не возникло. В день 14-летия получены 200 и привязка. Карточки без даты успешно приняты. Штатный unit-тест сверил секунду до порога и сам порог на фиксированных часах. [Go](../../backend/cmd/rodnik/accept_invitation_test.go#L242) · [Тест возраста](../../backend/access/accept_invitation_test.go#L9) |
| FT-002-AC-009 | Токен интервью дал 403 при просмотре и принятии с сеансом и 401 без сеанса. Членства и привязки нет, ссылка интервью осталась `active`. [Go](../../backend/cmd/rodnik/accept_invitation_test.go#L255) |
| FT-002-AC-010 | Отозванная после просмотра и использованная ссылки дали 403 другому человеку. При потере успешного ответа Chromium открыл дерево через GET, отправив ровно один POST принятия. После перезапуска Go повтор от владельца дал 409, карточка и единственная привязка сохранились. Оба порядка при перекрывающихся транзакциях подтверждены ниже. [Go](../../backend/cmd/rodnik/accept_invitation_test.go#L268) · [Chromium](../../frontend/accept-invitation.spec.ts#L45) |

### Новые локальные наблюдения

В общем прогоне были два последовательных случая и гонка, допускающая любую ветвь. Для требования карточки об обоих порядках фиксации понадобились отдельные наблюдения. В каждом случае действия отправителя и получателя прошли через обычные HTTP-обработчики на двух отдельных соединениях. Координирующая транзакция только удерживала строку приглашения. `pg_blocking_pids` подтвердил очередь обоих запросов до её освобождения. Два запуска на чистых PostgreSQL с Goose дали одинаковые исходы.

| Первое действие | HTTP принятия | HTTP отзыва | PostgreSQL после фиксации | Принятие третьим аккаунтом |
| --- | ---: | ---: | --- | ---: |
| Принятие | 200 | 403 | `used`, 1 членство, 1 привязка к целевой карточке | 403 |
| Отзыв | 403 | 204 | `revoked`, 0 членств, 0 привязок | 403 |

Команды ниже запущены из корня временной копии. `$RUN` обозначает `/tmp/rv032.RD5u5X`. Перед запуском и после него сверены 246 файлов `backend`, `frontend` и `docs/design`. Go 1.25.5, PostgreSQL 18.7, Playwright 1.62.1, Chromium 151.0.7922.34. PostgreSQL работал через временный Unix socket, сайт по HTTPS на loopback, Telegram подменён. Источники модулей использованы из локального кэша.

| Команда | Старт UTC | Код | Время |
| --- | --- | ---: | ---: |
| `go -C backend test -overlay "$RUN/verify-overlay.json" -count=2 -timeout=60s -run '^TestAcceptInvitationFT002$' -v ./cmd/rodnik` | 05:55:10 | 0 | 2,379 с |
| `npm --prefix frontend run build:stage` | 05:54:13 | 0 | 8,295 с |
| `npm --prefix frontend run test:smoke -- --grep 'FT-002-AC-001 / AC-010' --workers=1 --trace=off --output "$RUN/pw-output"` | 05:54:21 | 0 | 7,713 с |

Для повторения Go-проверки применить [патч](../../.tasks/TASK-032-T3-FT-002-W3/verify-032-postgres.diff) в отдельный файл. В командах `$PATCH` — абсолютный путь к этому патчу, `$RUN` — каталог временной копии, в `$RUN/source` находятся исходники.

```bash
cd "$RUN/source"
patch -s -p1 -o "$RUN/accept_invitation_verify_test.go" < "$PATCH"
jq -n --arg from "$PWD/backend/cmd/rodnik/accept_invitation_test.go" \
  --arg to "$RUN/accept_invitation_verify_test.go" \
  '{Replace: {($from): $to}}' > "$RUN/verify-overlay.json"
```

Браузерные сценарии заняли 3,1 с и 2,0 с. Кластеры удалены штатной обвязкой, удаление проверено после каждого Go- и браузерного сценария. Вывод Playwright и временная копия удалены, скриншотов, сырых или сжатых трассировок не осталось.

Сквозные сценарии FT-005 (фото и биография), FT-009 (правка биографии владельцем) и FT-018 (гостевая беседа) остаются на проверку со смежными функциями. [Отчёт 01](../../.tasks/TASK-032-T3-FT-002-W3/TASK-032-T3-FT-002-W3-S-VERIFY-final-report-docs-01.md) передан родителю для следующего этапа и checkpoint.
