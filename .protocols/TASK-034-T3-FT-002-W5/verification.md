# Проверка исполнителя
- go -C backend generate ./... PASS, generate-go.log.
- npm --prefix frontend run generate:api PASS, generate-api.log.
- npm --prefix frontend run build:stage PASS, build.log.
- go -C backend test -count=1 -run '^$' ./... PASS compilation, compile.log.
- go -C backend test -count=1 -v -run '^(TestInvitationIssueFilterFormat|TestVerifiedTelegramUsername|TestInvitationAcceptanceAge|TestModuleImportsFT001AC013|TestRegistrationAgeHTTP|TestOlderOnSide)$' ./... PASS (6 selected non-PG tests, all packages compile), targeted-tests.log.
- Broader selected non-PG run including TestInvitationRevokeHTTPFormat and TestAcceptInvitationHTTPFormat FAIL: old nil Service fixture panics when 033 attempts to record a malformed invitation. non-pg.log is genuine failure, not passing gate. Orchestrator notified for correction before final validation.
- npm --prefix frontend run test:smoke -- --list PASS, 27 tests in 19 files including both journal profiles; discovery only.
- Actual full Go/PostgreSQL/Playwright gates NOT RUN; no independent verdict or claim-specific RED/GREEN. All logs in .tasks/TASK-034-T3-FT-002-W5/.

## Независимая проверка · 2026-12-30

Проверен FT-002-AC-012, часть REQ-043 и REQ-045 о доступе администратора своего окружения и поиске нужной попытки. Карточка T3 `in_progress` индексирована один раз. TASK-026 и TASK-033 имеют `done`, плана и Backbone касалась ревизия 2. Проверена копия HEAD `611710e` с фактической рабочей правкой локатора. [Карточка и прямые SDD-входы](../../.memory-bank/tasks/TASK-034-T3-FT-002-W5.task.json) · [Handoff](handoff.md#попытка-1--актуальная-передача) · [Отпечатки](../../.tasks/FT-002/final-local-checks/final/source-fingerprints.log)

### Основание и границы

- Контракты требуют при каждом чтении действующий служебный сеанс текущего окружения, до 50 строк, сортировку по времени и ID в обратном порядке, фильтры участника, причины и периода. Отказ не содержит записей. Известное имя Telegram берётся из проверенного профиля. Публичный ответ журнала содержит только поля OpenAPI и скрывает внутренний Telegram ID, семейные данные, ключи и токены. [AC-012](../../.memory-bank/features/FT-002-tree-invitation.md#ft-002-ac-012) · [Служебный доступ](../../.memory-bank/contracts/resource-access.md#служебный-доступ) · [HTTP](../../.memory-bank/contracts/http-api.md#журнал-приглашений) · [Журнал и хранение](../../.memory-bank/domains/account-access.md#журнал-приглашений) · [Инварианты](../../.memory-bank/invariants.md#доступ-и-публикация)
- По AD-001, AD-007 и AD-008 HTTP проверяет форму параметров, Go-модуль «Доступ» проверяет право и читает PostgreSQL через sqlc/pgx, точка сборки подключает модули. Операция журнала остаётся внутри «Доступа» и читает его таблицы. Для неё нет обратного вызова в «Дерево». Свежий `TestModuleImportsFT001AC013` прошёл. Vue использует Fetch и типы OpenAPI. Фильтры, причины и сообщение об отсутствии контакта локализованы. В обоих профилях журнал помещается в окно. [Карта модулей](../../.memory-bank/contracts/boundary-map.md#modules) · [Карта вызовов](../../.memory-bank/contracts/boundary-map.md#dependency-graph) · [HTTP-адаптер](../../backend/access/admin_invitation_issues_http.go#L69) · [Сервис](../../backend/access/list_invitation_issues.go#L9) · [Frontend SDD](../../.memory-bank/architecture/frontend-architecture.md#проблемы-с-приглашениями)
- Проверены только временные кластеры с Goose и Unix socket, подмена Telegram и HTTPS на loopback, вымышленные данные и служебные пары. `TestIsolation` подтвердил запрет TCP, ожидаемый каталог, остановку и удаление даже при ошибке. Адрес действия «Написать» сверялся без открытия. [Изоляция](../../.memory-bank/testing/postgresql-integration.md#изоляция)

### Путь исполнителя и повтор

Предреализационного RED по продукту AC-012 нет. Отдельный исторический повтор отменён решением владельца. До правки локатора независимый smoke дал два таймаута по 90 с. В диагностике точный `getByLabel` находил 0 элементов, доступная роль combobox — 1, штатный фильтр возвращал 200 и одну строку. Это реальные наблюдения сбоя теста. Текущий diff меняет только локатор «Причина» для этой карточки. Следующие утверждения о результатах, контакте и доступе сохранены. [Решение владельца](../FT-002/plan.md#решение-владельца-2026-12-29) · [Прежний smoke](../../.tasks/FT-002/final-local-checks/smoke.log) · [Диагностика](../../.tasks/FT-002/final-local-checks/diagnostics.log) · [Diff](../../.tasks/FT-002/final-local-checks/final/source-fingerprints.log)

Полный Go/PostgreSQL первого независимого прогона переиспользован после совпадения дерева и SHA-256 всех 150 файлов backend, включая миграции, тесты и зависимости. Исполнительский целевой прогон прочитан как контекст. В текущем снимке независимо повторены пять Go-проверок, обе сборки, генерация и полный smoke. Файловый Go proxy решил ошибку получения метаданных при отключённом proxy, итоговая генерация совпала с входом. Полный smoke 29/29, tree 25/25, Vitest 15/15. `mb-doctor --strict` сообщил три ошибки оформления доказательств прежних закрытых задач 028, 032 и 033. [Команды и факты](../../.tasks/FT-002/final-local-checks/final/summary.md)

### Свежие наблюдения

- `TestInvitationIssueJournalFT002AC012` на PostgreSQL 18.7 прошёл за 1,82 с. В своём окружении 54 события, страницы 50 и 4, в другом окружении одна своя запись. Все ID и порядок обеих страниц сверены с SQL. При равном времени сортировка по ID, сверхдалёкая страница пуста с корректным total. Сочетание ID, причины и границ времени вернуло одну ожидаемую строку. Сверены восемь полей DTO, null для неизвестного участника, сохранение и очистка проверенного имени. Миграция заполненной схемы с 9 до 11 и чистая схема прошли. [Тест фильтров и страниц](../../backend/access/list_invitation_issues_test.go#L155) · [Go-журнал](../../.tasks/FT-002/final-local-checks/final/go-034.log)
- Действующий администратор своего окружения получил 200. Обычный сеанс получил 403. Анонимный, чужой и отозванный служебные сеансы получили 401 с пустым телом. Дополнительно проверены одинаковое правило `no-store` и чтение из нового соединения. Реальное чтение новым Go-процессом на той же БД наблюдалось в текущем smoke AC-013 и при предыдущей сверке TASK-033 через тот же маршрут. [Матрица ролей](../../backend/access/list_invitation_issues_test.go#L187) · [Проверка после перезапуска](../TASK-033-T3-FT-002-W4/verification.md#перезапуск-go)
- Оба Chromium-профиля TASK-034 прошли целиком на чистых кластерах. В 360×740 тест занял 5,2 с, в 1440×900 — 4,5 с. Проверены страницы 50 и 2, затем одна нужная запись при сочетании фильтров, корректный адресат, отсутствие ссылки без контакта, выход соседней вкладки, скрытый журнал и 401 с пустым телом для запроса следующей страницы. [Сценарий](../../frontend/admin-invitation-issues.spec.ts#L32) · [Браузерный журнал](../../.tasks/FT-002/final-local-checks/final/smoke.log)

### Заключение

VERDICT: PASS

Функциональный результат TASK-034 доказан в текущей копии. [Отчёт 01](../../.tasks/TASK-034-T3-FT-002-W5/TASK-034-T3-FT-002-W5-S-VERIFY-final-report-docs-01.md). Следующий этап для владельца очереди — `/red-verify TASK-034-T3-FT-002-W5`.
