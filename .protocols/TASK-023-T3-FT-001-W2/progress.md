# progress — TASK-023-T3-FT-001-W2

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-017 / REQ-043
- RED command/probe: `go -C backend test -count=1 -v ./cmd/rodnik -run '^TestAdminFT001AC017$'`
- RED observation and evidence: POST с верной парой вернул 404 вместо 204 на двух подготовленных локальных кластерах, [red.log](../../.tasks/TASK-023-T3-FT-001-W2/red.log).
- GREEN command/probe: `go -C backend test -count=1 -v ./cmd/rodnik -run '^TestAdminFT001AC017$'`
- GREEN observation and evidence: [Таблица запросов](../../.tasks/TASK-023-T3-FT-001-W2/green.log). Локальные пары дают 204. Другой пароль, логин, cookie другого окружения, отсутствие настроек или сеанса, отзыв и истечение срока дают 401. Обычный сеанс с подменой роли даёт 403. Служебный сеанс не открывает дерево (401). После входа в БД 2 и 0 обычных аккаунтов как до него, по 0 членств и привязок. Goose с нуля, с версии 2 и повторно, pgx и sqlc подтвердили сохранность данных.
- claim-equivalent probe changes and rationale: исходный запрос сохранён. Добавлены проверки отказов и границ, перечитывание БД и повторный вход.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster, Open, отдельные Unix-сокеты с проверкой data_directory, остановка и удаление через defer. Браузер ограничен локальным origin. Синтетические данные. Без выкладки, реальных секретов, внешних служб или удалённых БД.
- skipped probes or gaps (if any): нет.

## Изменения

- backend/access/{admin_http.go,admin_sign_in.go,admin_sign_in.sql,admin_sign_in.sql.go,access_http.gen.go,telegram_sign_in.go}. Владелец «Доступ» проверяет служебную пару и сеанс, общий выход отзывает ключ. Адаптер и sqlc рядом с операцией, общие конструктор и выход в существующем файле. Нет новых межмодульных вызовов. Дерево по-прежнему использует CurrentAccount.
- backend/{rodnik.openapi.yaml,sqlc.yaml,migrations/00003_admin_sessions.sql,cmd/rodnik/stage.go,cmd/rodnik/admin_sign_in_test.go}. Тест на уровне сборки проверяет реальные маршруты и внедрение настроек.
- frontend/{src/admin/AdminSignIn.vue,src/record-api.d.ts,src/stage.ts,admin-sign-in.spec.ts,browser-site.ts,package.json}. Вне подсказок нужны маршрут, локализация, запуск настоящего Go и включение теста в smoke.
- deploy/{compose.yaml,stage-release.sh} и .memory-bank/runbooks/stage-server.md. .gitignore уже исключает .env. Прежнее подключение БД сохраняется.
- Карточка, протокол и артефакты этой задачи. Hard write_boundary не задана. Forbidden scope не затронут.

## Commands run (with results)

Из корня после `source /tmp/rodnik-tools.AuyyRwy2/env`.

- `go -C backend generate ./...`, `npm --prefix frontend run generate:api`, `go -C backend test -count=1 ./...`, `npm --prefix frontend run build:stage` завершились успешно, [gates.log](../../.tasks/TASK-023-T3-FT-001-W2/gates.log).
- `npm --prefix frontend run test:smoke` 4/4, включая AC-017 на 360×740 и 1440×900, прямую ссылку, ошибочный и верный ввод, обновление, перезапуск Go с той же БД, выход и удаление кластера. [smoke.log](../../.tasks/TASK-023-T3-FT-001-W2/smoke.log). Предварительно прошёл отдельный запуск из frontend через `./node_modules/.bin/playwright test admin-sign-in.spec.ts --reporter=list`.
- `python3 .tasks/TASK-023-T3-FT-001-W2/check_environment.py` проверил Git, Compose config на временной .env и отсутствие маркеров в артефактах Go, Vue и миграциях. [environment.log](../../.tasks/TASK-023-T3-FT-001-W2/environment.log). Проверены явные пути копирования deploy/stage.sh и Dockerfile, `bash -n deploy/stage-release.sh` и `git diff --check` успешны.

Следующий шаг — /verify TASK-023-T3-FT-001-W2.
