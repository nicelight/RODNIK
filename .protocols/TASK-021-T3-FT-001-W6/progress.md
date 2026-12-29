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
