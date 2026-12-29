# Progress — TASK-021-T3-FT-001-W6

## Claim-linked RED / GREEN (T2/T3)

### Подготовка семей
- attempt: 1
- applicability: applicable
- skipped probes or gaps (if any): Исходная реализация не создавала ни одного участника. Прямое наблюдение дублей, частичной записи и сброса правки до реализации было невозможно.
- accepted claim locator(s): .memory-bank/contracts/resource-access.md#подготовка-тестовых-семей-на-stage
- accepted not-applicable reason and alternative proof: не требуется
- RED command/probe: go -C backend test -count=1 ./cmd/rodnik -run '^TestStageFamilies$'
- RED observation and evidence: [исходный запуск](../../.tasks/TASK-021-T3-FT-001-W6/baseline.txt) получил 0 привязок вместо 16 при заданных тестовых настройках.
- GREEN command/probe: go -C backend test -count=1 ./... (TestStageFamilies и TestStageUpgrade в backend/cmd/rodnik/stage_families_test.go).
- GREEN observation and evidence: Goose с нуля и с v5, повтор с перечитыванием через pgx/sqlc. Прежняя семья из двух человек, привязка Telegram, родство и два обычных аккаунта на отдельной БД сохранены. На stage 2 дерева, 16 человек, карточек, связей, аккаунтов, членств и привязок, сеансов нет. CHECK на ключе 12 прерывает вторую семью. Сравнение всех строк до и после сбоя, перестановки логинов разных семей и подмены привязки 16 не выявило изменений. После успешного повтора сохранились все ID, связи, имя «Исправлено» и ревизия 2.
- claim-equivalent probe changes and rationale: вместо прежней сборки stageRoutes с настройками процесса новая initializeStage принимает их явно и возвращает ошибку. Добавлены снимки БД для проверки отката и повтора.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open, отдельные каталоги и локальные сокеты, сверка data_directory, остановка и удаление при возврате. Вложенные t.Run сохраняют очистку при ошибках. Только вымышленные данные.

### Вход и права
- attempt: 1
- applicability: applicable
- skipped probes or gaps (if any): Физические проверки отложены. Реальных стендов и сервисов не касались.
- accepted claim locator(s): .memory-bank/contracts/resource-access.md#тестовый-вход-на-stage
- accepted not-applicable reason and alternative proof: не требуется
- RED command/probe: go -C backend test -count=1 ./cmd/rodnik -run '^TestStageFamilies$'
- RED observation and evidence: [исходный запрос](../../.tasks/TASK-021-T3-FT-001-W6/baseline.txt) POST /api/access/stage с вымышленной парой вернул 404 вместо 204.
- GREEN command/probe: go -C backend test -count=1 ./... и из frontend ./node_modules/.bin/playwright test stage-sign-in.spec.ts --reporter=list
- GREEN observation and evidence: TestStageFamilies проверяет вход всех 16 по одному паролю, 401 для незнакомого логина и неверного пароля, 403 без X-Rodnik, 404 без конфигурации. В frontend/stage-sign-in.spec.ts смена Малики на Веру, свой результат в поиске и пустой чужой, прямое чтение чужого дерева и PATCH чужой карточки отклонены с 403, служебная статистика закрыта для обоих. Администратор видит 2 онлайн из 16.
- claim-equivalent probe changes and rationale: тот же POST для всех 16 и отрицательных случаев, расширен сценарий до проверки полномочий в Chromium 360×740.
- T3 isolation/cleanup/permission evidence: отдельный testpostgres.WithCluster для Playwright, локальный httptest TLS, только свой origin, случайные учётные данные, проверена очистка каталога. Go использует тот же механизм изоляции.

## Команды и результаты

Из корня после source /tmp/rodnik-tools.AuyyRwy2/env прошли go -C backend generate ./..., npm --prefix frontend run generate:api, go -C backend test -count=1 ./... и npm --prefix frontend run build:stage. Из frontend ./node_modules/.bin/playwright test stage-sign-in.spec.ts admin-sign-in.spec.ts telegram-sign-in.spec.ts --reporter=list — 3/3. Внешняя авторизация заменена тестовым адаптером. В промежуточной сборке была коллизия имени issueSession с sqlc, устранена именем issueSiteSession. Локальный Foundation без маршрута POST возвращает 405.

После расширения проверки второго окружения повторены npm --prefix frontend run build:stage и из frontend ./node_modules/.bin/playwright test stage-sign-in.spec.ts --reporter=list. [Сборка](../../.tasks/TASK-021-T3-FT-001-W6/build.log) и [Playwright](../../.tasks/TASK-021-T3-FT-001-W6/browser.log) прошли. На втором локальном сервере с отдельной БД без настроек семей те же данные дали 404, дерево 401, администратор увидел 0 из 0. Оба каталога удалены. git diff --check без замечаний.

## Попытка 2
Результаты попытки 1 supporting-only. Возобновлено по [нарушению отзыва](red-verification.md).

### Claim-linked RED / GREEN (T2/T3) — отзыв тестовых сеансов
- attempt: 2
- applicability: applicable
- skipped probes or gaps (if any): физические проверки отложены, стенд не затронут.
- accepted claim locator(s): .memory-bank/contracts/resource-access.md#тестовый-вход-на-stage и #серверные-сеансы, правило «Отзыв». Основание коррекции — [semantic-fail попытки 1](red-verification.md).
- accepted not-applicable reason and alternative proof: не требуется
- RED command/probe: go -C backend test -count=1 ./cmd/rodnik -run '^TestStageSessionRevocation$'
- RED observation and evidence: [до исправления](../../.tasks/TASK-021-T3-FT-001-W6/retry-red.log) при выключении входа сеансы обоих участников оставались активными. Маячок и проверка сеанса 204, дерево и PATCH 200. После повторного включения старые ключи по-прежнему открывали данные.
- GREEN command/probe: go -C backend test -count=1 ./cmd/rodnik -run '^TestStageSessionRevocation$' -v
- GREEN observation and evidence: [после исправления](../../.tasks/TASK-021-T3-FT-001-W6/retry-green.log) перезапуск с прежней конфигурацией сохраняет доступ. После отключения старые ключи обеих семей дают 401 на проверке сеанса, маячке, чтении и 401 на своей правке первого участника. Обычные сеансы Telegram и администратора дают 204. Имя «Лола», ревизия 2 и одна запись истории сохранены, нового маячка нет. Возврат настроек не восстановил старые сеансы, новый вход успешен.
- claim-equivalent probe changes and rationale: тот же тест с -v для фиксации кодов. Дополнительно [три запуска процессов](../../.tasks/TASK-021-T3-FT-001-W6/retry-restart.log) через go -C backend test -c для ./access и ./cmd/rodnik, затем из backend/access TestBrowserCluster и три отдельных TestAdminBrowser на том же сокете с включением, отключением и возвратом настроек. Запросы Python http.client к локальному TLS-обработчику, повтор прежней cookie на каждом запуске. Дерево 200 → 401 → 401, по новому ключу 200.
- T3 isolation/cleanup/permission evidence: только 127.0.0.1 и testpostgres.WithCluster с проверенным Unix-сокетом, случайными настройками и одноразовой БД, проверена очистка каталога. Telegram в браузерной проверке подменён адаптером.

После source /tmp/rodnik-tools.AuyyRwy2/env и export GOPROXY=file://$GOPATH/pkg/mod/cache/download npm_config_offline=true выполнены go -C backend generate ./..., npm --prefix frontend run generate:api, [go -C backend test -count=1 ./...](../../.tasks/TASK-021-T3-FT-001-W6/retry-go.log), [npm --prefix frontend run build:stage](../../.tasks/TASK-021-T3-FT-001-W6/retry-build.log) и из frontend [./node_modules/.bin/playwright test stage-sign-in.spec.ts admin-sign-in.spec.ts telegram-sign-in.spec.ts --reporter=list](../../.tasks/TASK-021-T3-FT-001-W6/retry-browser.log). Все успешны, включая повтор обеих исходных проверок подготовки и входа. После команд tail -7 не вывел сводку, перечитана через tail -n 8. git diff --check чист.
