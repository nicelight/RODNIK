# FT-001-AC-003
## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-003
- RED command/probe: go -C backend test -run TestLinkRelativesFT001AC003 -v -count=1 ./cmd/rodnik
- RED observation and evidence: .tasks/TASK-019-T3-FT-001-W6/red.log — 404, граф остаётся с одной старой связью, даже с действующим сеансом.
- GREEN command/probe: go -C backend test -run TestLinkRelativesFT001AC003 -v -count=1 ./cmd/rodnik. Из frontend — ./node_modules/.bin/playwright test link-relatives.spec.ts add-relative.spec.ts person-name.spec.ts relative-search.spec.ts --output=/tmp/rodnik-019-retest --reporter=list --workers=2
- GREEN observation and evidence: FT-001-AC-003. [Go](../../.tasks/TASK-019-T3-FT-001-W6/green.log) — 200 и повтор 200, к b → owner добавлена только a → owner, 4 человека и карточки со всеми вариантами и ревизиями сохранены. Перечитаны обе семьи через pgx/sqlc с нового подключения после каждого запроса. Пустые отказы без изменения графа при подмене каждого конца, дерева и аккаунта (403), совпадении концов и неполном вводе (400), без сеанса и после выхода (401).
- GREEN observation and evidence: FT-001-AC-003. [Playwright](../../.tasks/TASK-019-T3-FT-001-W6/retest.log) — Chromium Pixel 5, отдельно поиск по «Ҷамшед» и «Джамшед» (по одной своей карточке c-c) и выбор после раскрытия ветви. До подтверждения граф не меняется. В обоих случаях после POST с X-Rodnik 200, связь c → e, 5 прежних карточек, на экране и при чтении 4 связи вместо 3. Все 6 тестов прошли.
- claim-equivalent probe changes and rationale: исходный Go-тест не менялся. Первый браузерный прогон и диагностика на исходной сборке ожидали response.json() после POST. Клиент стал читать сохранённые ID из ответа и оставлять оба портрета раскрытыми при пересчёте дерева. Дополнительно проверены четыре линии.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster, Unix socket, запрет TCP, SHOW data_directory в Open и перед psql, pg_ctl fast stop и удаление своего временного каталога через defer. В Playwright проверено отсутствие каталога после завершения, подменён Telegram, блокировка запросов за пределы тестового TLS-сайта. Предупреждения тестового сертификата не помешали проверкам.
- skipped probes or gaps (if any): физические устройства отложены владельцем, внешних вызовов, реальных данных и выкладки нет. Независимые проверки впереди.

## Gates
После source /tmp/rodnik-tools.AuyyRwy2/env из корня прошли go -C backend generate ./..., npm --prefix frontend run generate:api (при повторе SHA-256 файлов Go, sqlc и Fetch совпали, generation.log), go -C backend test -count=1 ./... (go.log), npm --prefix frontend run build:stage (build.log), git diff --check. Логи в .tasks/TASK-019-T3-FT-001-W6. Нет кандидатов на reuse.

## Файлы и границы
- backend/rodnik.openapi.yaml, backend/sqlc.yaml, backend/tree/{link_relatives.go,link_relatives.sql,link_relatives.sql.go,tree_http.go,tree_http.gen.go}, backend/access/tree_membership.go (уточнён комментарий), backend/cmd/rodnik/link_relatives_test.go. Интеграционный тест в cmd использует готовый стенд. Дерево → Доступ через ForAddRelative по «Полномочиям на действие», проверка обоих personId в разрешённом дереве и единственная запись parent_links в одной транзакции. Дубль обрабатывает уникальный ключ. Схема хранения не менялась.
- frontend/{package.json,link-relatives.spec.ts,src/record-api.d.ts,src/stage.ts,src/tree/FamilyTree.vue}. Повторно использованы поиск, переходы, роль, форма и загрузка дерева в существующем компоненте. Дополнения нужны для i18next, smoke и генерации.
- В .memory-bank/contracts/http-api.md конкретизирована существующая операция. Дополнительно изменены статус своей карточки, свой протокол и артефакты. Изменения условий планирования нет. Жёсткого списка путей нет, запрещённая область не затронута.

Обе проверки с первой версией поиска (browser.log и локальная диагностика DEBUG=pw:api для link-relatives.spec.ts) дождались тайм-аута 90 с. После их завершения find /tmp по шаблону /tmp/rodnik-[0-9]+ не нашёл ни одного каталога кластера. Итоговый прогон на обновлённой сборке — retest.log, 6/6.
