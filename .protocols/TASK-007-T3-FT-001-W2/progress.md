# Ход выполнения

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- skipped probes or gaps (if any): нет
- accepted claim locator(s): FT-001-AC-013
- RED command/probe: `go -C backend test -count=1 -run TestStartTreeFT001AC013 -v ./cmd/rodnik`, после перехода в in_progress, до изменения продукта.
- RED observation and evidence: POST /api/tree с именем и вымышленным сеансом вернул 404 вместо 200. Карточки нет. [red.log](../../.tasks/TASK-007-T3-FT-001-W2/red.log).
- GREEN command/probe: `go -C backend test -count=1 -v -run FT001AC013 . ./cmd/rodnik`, `npm --prefix frontend run test:smoke`.
- GREEN observation and evidence: [green.log](../../.tasks/TASK-007-T3-FT-001-W2/green.log) — POST 200, два одновременных запроса и повтор после миграции дали те же ID, в каждой из пяти таблиц одна строка. При сбое на COMMIT получен 503 и ноль строк во всех пяти. GET до начала вернул null, после входа от другой семьи с чужим ID — пустой 403, без сеанса и после выхода — 401. Проверены роли концов связи и статусы браков, неверный JSON, X-Rodnik и диагностика импорта. [browser.log](../../.tasks/TASK-007-T3-FT-001-W2/browser.log) — после потери ответа и повтора на телефоне, рестарта Go и нового входа на компьютере совпали дерево fe99fe42-71bb-47e0-b415-859558a0a23a, карточка bfc39300-8b21-4113-9a14-0815ea639f57 и человек 531b3419-6782-4593-88f4-6c0fe46184f4. Дважды сверены с БД с нового подключения.
- claim-equivalent probe changes and rationale: исходный POST дополнен гонкой, отказами и сверкой после Goose. В Playwright чтение ответа повтора через waitForResponse зависало при уже открытой карточке. Сравнение перенесено в обработчик route.fetch перед передачей браузеру.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open проверяют временную БД на закрытом сокете, data_directory при подключении. Миграции с нуля, с версии 1 с аккаунтами и сеансами, повтор с карточкой. pgx и sqlc. Только подменённый вход и локальные процессы. После трёх тайм-аутов подтвердил остановку по журналам PostgreSQL и отсутствию postmaster.pid и удалил оставшиеся каталоги этих трёх прогонов. Финальный прогон автоматически подтвердил удаление. Запрещённая область не затронута.

## Проверки
Из корня с `source /tmp/rodnik-tools.AuyyRwy2/env` прошли все четыре команды [карточки](../../.memory-bank/tasks/TASK-007-T3-FT-001-W2.task.json) в указанном порядке — [gates.log](../../.tasks/TASK-007-T3-FT-001-W2/gates.log). Также прошли `go -C backend build -o rodnik ./cmd/rodnik`, `npm --prefix frontend run build` и три сценария smoke. Скриншоты [ввода](../../.tasks/TASK-007-T3-FT-001-W2/start.png), [телефона](../../.tasks/TASK-007-T3-FT-001-W2/phone.png) и [компьютера](../../.tasks/TASK-007-T3-FT-001-W2/desktop.png). Кандидатов для переиспользования проверок нет.

## Изменённые файлы
AD-001/006/007/010. «Дерево» управляет транзакцией. Только публичные операции «Доступа» ForTreeStart, JoinNewTree, ForTreeRead определяют владельца и членство, блокировка аккаунта упорядочивает начало. HTTP и сборка передают запросы, общий OpenAPI определяет маршруты и типы. Права и хранение соответствуют карте зависимостей. Дополнительно к подсказкам карточки нужны генерация, SQL, подключение экрана при входе, общая подмена Telegram и запуск smoke. Проверка через cmd/rodnik покрывает срез через реальные маршруты. Статус карточки и протокол этой попытки обновлены. Ограничений по путям нет.

- backend/access/browser_site_test.go
- backend/access/models.go
- backend/access/telegram_sign_in_test.go
- backend/access/tree_membership.go
- backend/access/tree_membership.sql
- backend/access/tree_membership.sql.go
- backend/cmd/rodnik/stage.go
- backend/cmd/rodnik/start_tree_test.go
- backend/migrations/00002_start_tree.sql
- backend/module_imports_test.go
- backend/rodnik.openapi.yaml
- backend/sqlc.yaml
- backend/tree/db.go
- backend/tree/models.go
- backend/tree/start_tree.go
- backend/tree/start_tree.sql
- backend/tree/start_tree.sql.go
- backend/tree/tree_http.gen.go
- backend/tree/tree_http.go
- frontend/browser-site.ts
- frontend/package.json
- frontend/src/access/TelegramSignIn.vue
- frontend/src/record-api.d.ts
- frontend/src/stage.ts
- frontend/src/tree/FamilyTree.vue
- frontend/start-tree.spec.ts
- frontend/telegram-sign-in.spec.ts
