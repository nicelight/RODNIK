# Progress — TASK-025-T3-FT-001-W3

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-019 / REQ-043, REQ-044
- accepted not-applicable reason and alternative proof: не требуется
- RED command/probe: `go -C backend test -count=1 -v ./access -run '^TestCountsFT001AC019$'`, после сборки из frontend `./node_modules/.bin/playwright test admin-counts.spec.ts --reporter=list`.
- RED observation and evidence: GET /api/access/admin/counts действующего администратора даёт 404 вместо 0 / 0, [red-go.log](../../.tasks/TASK-025-T3-FT-001-W3/red-go.log).
  Playwright после входа не получил ответа сводки за 5 с [red-web.log](../../.tasks/TASK-025-T3-FT-001-W3/red-web.log).
- GREEN command/probe: та же команда Go, после сборки из frontend `./node_modules/.bin/playwright test admin-counts.spec.ts admin-sign-in.spec.ts --reporter=list`.
- GREEN observation and evidence: [Go](../../.tasks/TASK-025-T3-FT-001-W3/green-go.log) и [Playwright](../../.tasks/TASK-025-T3-FT-001-W3/green-web.log) подтвердили [0 / 0](../../.tasks/TASK-025-T3-FT-001-W3/empty.png), [2 / 3 с тремя контекстами](../../.tasks/TASK-025-T3-FT-001-W3/two-devices.png), [2 / 3 в 359 с](../../.tasks/TASK-025-T3-FT-001-W3/before.png), [1 / 3 в 360 с](../../.tasks/TASK-025-T3-FT-001-W3/boundary.png), [снова 2 / 3](../../.tasks/TASK-025-T3-FT-001-W3/resumed.png). В Go вторая БД 0 / 1, после перезапуска результаты те же и последняя метка первого аккаунта перечитана через pgx и sqlc. На обычном сеансе 403, без cookie, с чужим служебным сеансом в обе стороны и после выхода 401, везде пустые тела. Служебные сеансы на числа не влияют.
- claim-equivalent probe changes and rationale: Go без изменений. В первом браузерном прогоне после реализации ожидание ответа захватило первоначальную проверку без входа. Уточнено ожидание HTTP 200 после авторизации. Проверка тела, экрана и отказов сохранена.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open, временные Unix-сокеты и сверка data_directory до миграций, fast stop и удаление в defer. Успешная проверка отсутствия каталога в Playwright. Локальный TLS с тестовым сертификатом (в логах есть повторные подключения Chromium), подмена Telegram и блокировка внешних адресов. Только вымышленные данные.
- skipped probes or gaps (if any): физические устройства отложены по плану, проверка на 360×740 в Chromium. Все проверки карточки выполнены.

## Изменения
- backend/access/{account_counts.go,account_counts.sql,account_counts.sql.go,account_counts_test.go,admin_sign_in.go,admin_http.go,access_http.gen.go}, backend/{rodnik.openapi.yaml,sqlc.yaml}. Один снимок SQL с отдельным условием по индексированной метке, одни часы для проверки прав и порога. Операцию ведёт «Доступ», HTTP только переводит запрос и ответ, Register уже подключён в cmd/rodnik. Дополнения к подсказкам карточки нужны для генерации и существующей проверки прав, новых межмодульных вызовов нет.
- frontend/{src/admin/AdminSignIn.vue,src/stage.ts,src/record-api.d.ts,admin-counts.spec.ts,browser-site.ts,package.json}. Подписанные значения помещены в существующий экран без отдельного компонента. Словарь, запуск процесса с фиксированным временем и включение в smoke. Списки за TASK-026.
- Карточка, протокол и артефакты TASK-025. write_boundary отсутствует, forbidden_scope соблюдён. Проверенные спецификации, пути и план актуальны.

## Commands run (with results)
Из корня после `source /tmp/rodnik-tools.AuyyRwy2/env`. [gates.log](../../.tasks/TASK-025-T3-FT-001-W3/gates.log) — успешно `go -C backend generate ./...`, `npm --prefix frontend run generate:api`, `go -C backend test -count=1 ./...`, `npm --prefix frontend run build:stage`, `git diff --check`.

Дополнительно `npm --prefix frontend run test:smoke`. [Первый запуск](../../.tasks/TASK-025-T3-FT-001-W3/smoke.log) 6/7, существующий start-tree.spec.ts:24 выдал «Route is already handled!». [Повтор без правок](../../.tasks/TASK-025-T3-FT-001-W3/smoke-repeat.log) 7/7, сводка прошла оба раза. Причина нестабильности другого сценария не установлена.

## Попытка 2
Материалы попытки 1 — supporting-only. Основание коррекции [red-verification.md](red-verification.md).

### Claim-linked RED / GREEN (T2/T3)
- attempt: 2
- applicability: applicable
- skipped probes or gaps (if any): физические устройства отложены по решению владельца
- accepted claim locator(s): FT-001-AC-019 / REQ-043, REQ-044, [Админка при потере доступа](../../.memory-bank/architecture/frontend-architecture.md#админка)
- accepted not-applicable reason and alternative proof: не требуется
- RED command/probe: сохранён исходный RED попытки 1. Дополнительно до исправления `npm --prefix frontend run build:stage` и из frontend `./node_modules/.bin/playwright test admin-counts.spec.ts --reporter=list`.
- RED observation and evidence: [повтор дефекта](../../.tasks/TASK-025-T3-FT-001-W3/retry-red.log). Вторая вкладка вышла, GET 401 пустой, в первой спустя 5 с по-прежнему видны два значения.
- GREEN command/probe: `npm --prefix frontend run test:smoke`, `go -C backend test -count=1 -v ./access -run '^TestCountsFT001AC019$'`, повтор браузерной команды из red-verification.md с новым бинарником access.test.
- GREEN observation and evidence: [исходная проба](../../.tasks/TASK-025-T3-FT-001-W3/retry-tabs.log) 0 / 3 в обеих вкладках → выход 204 → пустой 401, обе вкладки пусты без перезагрузки. [Playwright](../../.tasks/TASK-025-T3-FT-001-W3/retry-smoke.log) 7/7, после 2 / 3 обе вкладки очистились до возврата фокуса, [снимок](../../.tasks/TASK-025-T3-FT-001-W3/retry-after-logout.png). После нового входа и смены cookie на обычную проверка при фокусе дала 403 и убрала числа. [Go](../../.tasks/TASK-025-T3-FT-001-W3/retry-go.log) подтвердил 0/0, 2/3, 1/3, 2/3, отдельное 0/1, 359/360 с, новый процесс, отказы 401 и 403.
- claim-equivalent probe changes and rationale: к исходному сценарию добавлены выход из второй вкладки и утрата прав при возврате, прежние проверки чисел сохранены.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open, одноразовые БД с приватным сокетом и сверкой data_directory, автоматический fast stop, проверки отсутствия каталогов. Локальные подмены, сторонние адреса заблокированы, данные вымышленные.

Дополнительно [retry-gates.log](../../.tasks/TASK-025-T3-FT-001-W3/retry-gates.log) — успешно `go -C backend generate ./...`, `npm --prefix frontend run generate:api`, `go -C backend test -count=1 ./...`, `npm --prefix frontend run build:stage`, `git diff --check`. Окружение как в попытке 1.

В попытке 2 изменены frontend/src/admin/AdminSignIn.vue и frontend/admin-counts.spec.ts, протокол и артефакты. Экран использует существующий канал rodnik-logout и проверяет сводку при возврате фокуса. Ответ начатого до выхода запроса не восстановит прежнюю сводку. Контракты, сервер и границы модулей сохранены. write_boundary не задана, forbidden_scope соблюдён.
