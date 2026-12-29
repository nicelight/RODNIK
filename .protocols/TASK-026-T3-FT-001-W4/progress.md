# Progress — TASK-026-T3-FT-001-W4

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-020 / REQ-043, REQ-044
- accepted not-applicable reason and alternative proof: не требуется
- RED command/probe: go -C backend test -count=1 -v ./access -run '^TestListsFT001AC020$'
- RED observation and evidence: [red.log](../../.tasks/TASK-026-T3-FT-001-W4/red.log) — действующий администратор получает 404 вместо первой страницы зарегистрированных.
- GREEN command/probe: та же команда Go и из frontend после сборки ./node_modules/.bin/playwright test admin-lists.spec.ts --reporter=list
- GREEN observation and evidence: [Go и полные ответы](../../.tasks/TASK-026-T3-FT-001-W4/green.log), [Chromium и последовательности ID](../../.tasks/TASK-026-T3-FT-001-W4/web.log), [запись экрана](../../.tasks/TASK-026-T3-FT-001-W4/lists.webm), [соседняя вкладка](../../.tasks/TASK-026-T3-FT-001-W4/logout.webm). При фиксированном времени сверены все ID, время или null и состав полей с независимым чтением через pgx. Онлайн [50](../../.tasks/TASK-026-T3-FT-001-W4/online1.png) и [1](../../.tasks/TASK-026-T3-FT-001-W4/online2.png), зарегистрированы [50](../../.tasks/TASK-026-T3-FT-001-W4/registered1.png), [50](../../.tasks/TASK-026-T3-FT-001-W4/registered2.png) и [1](../../.tasks/TASK-026-T3-FT-001-W4/registered3.png), без пропусков и дублей. Смена со второй страницы в обе стороны начинает с первой. Проверены 0, 1, 50, 51, 101 и порог 359/360 с. Страница вне списка пуста с верным total, ошибочные параметры дают 400. Сеанс обычного пользователя 403, без сеанса, с сеансом второй базы или после отзыва 401, тела пусты. После выхода во второй вкладке задержанный ответ 200 не вернул данные.
- claim-equivalent probe changes and rationale: Go расширен проверкой переполнения смещения. В [первой проверке интерфейса](../../.tasks/TASK-026-T3-FT-001-W4/first-web.log) ожидался двузначный год. Уточнён формат Intl по выводу Chromium, сверяются полная дата и точное время каждой строки.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open, временные кластеры с приватными Unix-сокетами и проверкой каталога данных, миграции Goose, остановка fast и удаление в defer. Playwright проверяет отсутствие временного каталога. Синтетические аккаунты без карточек, отдельные служебные сеансы, только локальный TLS и блокировка внешних запросов. В логах есть повторные подключения Chromium к локальному тестовому сертификату.
- skipped probes or gaps (if any): физические устройства отложены по решению оператора, проверен Chromium 360×740, касание, клавиатура и мышь.

## Изменения

- backend/access/{list_accounts.go,list_accounts.sql,list_accounts.sql.go,list_accounts_test.go,account_counts.go,account_counts_test.go,admin_http.go,telegram_http.go,access_http.gen.go}, backend/{rodnik.openapi.yaml,sqlc.yaml}. «Доступ» проверяет сеанс и роль при каждом чтении. Один запрос к своей таблице для числа и страницы. Общее окно со сводкой, HTTP переводит вход и ошибки, включая 400 при сбое разбора GET до middleware. Существующая регистрация в cmd/rodnik уже подключает маршруты. Межмодульные связи без изменений.
- frontend/{src/admin/AccountList.vue,src/admin/AdminSignIn.vue,src/stage.ts,src/record-api.d.ts,admin-lists.spec.ts,browser-site.ts,package.json}. Список снимается вместе со сводкой при потере прав. Отмена запроса при переключении или уходе. Дополнения к подсказкам нужны для подключения компонента, локализации, генерации, тестовых данных в существующем сервере и запуска в smoke.
- Карточка, протокол и материалы TASK-026. write_boundary отсутствует, forbidden_scope соблюдён. Изменений требований, плана, нормативных ссылок и зависимостей не требуется.

## Commands run (with results)
После source /tmp/rodnik-tools.AuyyRwy2/env из корня успешно выполнены [четыре обязательные проверки](../../.tasks/TASK-026-T3-FT-001-W4/gates.log) — go -C backend generate ./..., npm --prefix frontend run generate:api, go -C backend test -count=1 ./..., npm --prefix frontend run build:stage. git diff --check без замечаний. [npm --prefix frontend run test:smoke](../../.tasks/TASK-026-T3-FT-001-W4/smoke.log) — 9 из 9, включая сводку и списки.
