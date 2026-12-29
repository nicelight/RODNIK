# Progress — TASK-015-T3-FT-001-W5
- state: verifying

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-002 / REQ-001, REQ-003, REQ-025. Та же карточка, обе связи, ревизия и журнал. При необходимости одобрения ввод сохранён без отправки.
- RED command/probe: go -C backend test -count=1 -v ./cmd/rodnik -run TestPersonName и в frontend npm run build:stage && ./node_modules/.bin/playwright test person-name.spec.ts --reporter=list
- RED observation and evidence: до изменений PATCH с текущей ревизией → 404 вместо 200 и 403, правка и журнал отсутствуют. После создания двух связей открыть редактор для ввода невозможно. .tasks/TASK-015-T3-FT-001-W5/red-go.log, red-browser.log.
- GREEN command/probe: go -C backend test -count=1 -v ./cmd/rodnik -run TestPersonName и в frontend ./node_modules/.bin/playwright test person-name.spec.ts add-relative.spec.ts --reporter=list
- GREEN observation and evidence: FT-001-AC-002. .tasks/TASK-015-T3-FT-001-W5/green-go.log — Goose 4 → 5 и повтор, отдельное подключение pgx/sqlc. c-middle/middle с обеими связями, Зуҳро и два варианта, ревизия 1 → 2, одна запись с автором author, временем и сверенными прежними и новыми значениями. Снимки совпадают при 403, 409, сбое триггера журнала (503). Для двух параллельных правок 200 и 409, журнал +1. Не владелец, другая семья и посторонний для ребёнка 13 лет получили пустые 403, родитель и владелец получили 200. Отдельно проверена очистка вариантов без смены имени.
- GREEN observation and evidence: FT-001-AC-002. browser.log, approval.png — на чистой БД реальный PATCH 200, затем при старшем родственнике 403 approval_required. На экране Саидҷон и сообщение о неотправленном запросе, опубликовано Саид. GET до и после отказа совпадает, журнал по-прежнему содержит только первую запись. Предложения не создаются, их хранения и отправки пока нет. При 409 показано Саидбек рядом со вводом, повтора нет. vitest.log — проверен запоздалый ответ при А → Б → А.
- claim-equivalent probe changes and rationale: после появления маршрута и редактора расширены те же пробы проверками данных, прав, конфликта и отката. В браузерной фикстуре временного старшего удаляем перед проверкой исходного единственного аккаунта тестовым сервером.
- T3 isolation/cleanup/permission evidence: WithCluster, listen_addresses пуст, pgx и psql по локальному сокету со сверкой data_directory, остановка и удаление через defer, Playwright проверяет исчезновение каталога. Вымышленные семьи, подмена Telegram, только loopback. Запреты соблюдены, write_boundary отсутствует.
- skipped probes or gaps (if any): физические устройства отложены оператором. Отправка на согласование вне объёма до FT-009.

## Команды и границы
Из корня после source /tmp/rodnik-tools.AuyyRwy2/env. go -C backend generate ./..., npm --prefix frontend run generate:api, go -C backend test -count=1 ./..., npm --prefix frontend run build:stage прошли (gates.log). В initial-gates.log первая проверка импортов отвергла новый публичный код отказа. В список добавлены только CardFacts и ErrApprovalRequired. Исходные отрицательные проверки сохранены. Исправлены неоднозначная колонка при sqlc и тип nullable дерева при сборке. В frontend ./node_modules/.bin/vitest run src/tree (11/11), повтор npm run build:stage (build.log), Playwright 2/2. git diff --check чист. Все логи в .tasks/TASK-015-T3-FT-001-W5, без кандидатов reuse.

Дерево ведёт транзакцию и журнал, блокирует карточку. Через публичные ForNameEdit и CheckNameEdit получает решение Доступа по полномочиям на действие. Активность учитывает входы и маячки за 60 суток. Возраст определяется при наличии даты рождения. Для установления стороны ветви используются связи родителей и детей в отдельном пакете Go (AD-007). Дополнения к ориентировочному списку нужны для генерации, проверки границы и расчёта родства. Редактор встроен в существующую форму FamilyTree с composable, переводами и тестом в test:smoke. Проверки маршрутов в cmd/rodnik используют существующую тестовую БД и вход.

## Изменённые файлы
Помимо карточки .memory-bank/tasks/TASK-015-T3-FT-001-W5.task.json, протокола и доказательств задачи
- backend/access/card_permissions.go
- backend/access/card_permissions.sql
- backend/access/card_permissions.sql.go
- backend/cmd/rodnik/update_person_name_test.go
- backend/migrations/00005_person_name.sql
- backend/module_imports_test.go
- backend/rodnik.openapi.yaml
- backend/sqlc.yaml
- backend/tree/kinship/generations.go
- backend/tree/kinship/generations_test.go
- backend/tree/tree_http.gen.go
- backend/tree/tree_http.go
- backend/tree/update_person_name.go
- backend/tree/update_person_name.sql
- backend/tree/update_person_name.sql.go
- frontend/package.json
- frontend/person-name.spec.ts
- frontend/src/record-api.d.ts
- frontend/src/stage.ts
- frontend/src/tree/FamilyTree.vue
- frontend/src/tree/useNameEditor.test.ts
- frontend/src/tree/useNameEditor.ts

## Далее
/verify TASK-015-T3-FT-001-W5

## Попытка 2
- attempt: 2
- applicability: applicable
- accepted claim locator(s): FT-001-AC-002 / REQ-001, REQ-003, REQ-025. Только действительно изменённые поля, сохранность ревизии и журнала при возврате к исходным вариантам. Сохранение ввода без отправки при необходимости одобрения.
- RED command/probe: [попытка 1](#claim-linked-red--green-t2t3), [semantic-fail](red-verification.md), red-same.spec.ts.txt.
- RED observation and evidence: .tasks/TASK-015-T3-FT-001-W5/red-same.log — после ввода и удаления второго варианта PATCH с исходным списком создал лишнюю ревизию и запись журнала. Настоящая правка получила 409. Исправление согласовано в checkpoint. Прежние результаты supporting-only.
- RED command/probe: в frontend ./node_modules/.bin/playwright test person-name.spec.ts --reporter=list
- RED observation and evidence: до исправления регрессия воспроизвелась, редактор показывал кнопку сохранения при исходном варианте и пустой строке (retry/red-browser.log).
- GREEN command/probe: после source /tmp/rodnik-tools.AuyyRwy2/env из корня go -C backend generate ./..., npm --prefix frontend run generate:api, go -C backend test -count=1 ./..., npm --prefix frontend run build:stage. В frontend ./node_modules/.bin/vitest run src/tree и ./node_modules/.bin/playwright test person-name.spec.ts add-relative.spec.ts --reporter=list. Дополнительно сценарий red-same.spec.ts.txt из [первой проверки](red-verification.md) в отдельной временной директории как same.spec.ts, с локальными ссылками на backend, node_modules и dist-stage, GOPROXY=off ./node_modules/.bin/playwright test same.spec.ts --reporter=list.
- GREEN observation and evidence: FT-001-AC-002. Все четыре проверки прошли, Vitest 11/11, Playwright 2/2 и исходная проба 1/1. Возврат к исходному списку с пустой или пробельной строкой убирает команду. Журнал остался на трёх записях. Смена имени с ревизией 4 отправила только имя и ревизию, ответ 200, в БД четыре записи, ревизия 5 и исходный вариант. Подтверждены также сохранение обеих связей, 403 без отправки с сохранением ввода и 409 при настоящем конфликте. .tasks/TASK-015-T3-FT-001-W5/retry/{gates,vitest,browser,same}.log.
- claim-equivalent probe changes and rationale: расширен frontend/person-name.spec.ts для проверки пробельных строк, точного тела PATCH и количества записей. Исходная проба повторена без изменений. В frontend/src/tree/useNameEditor.ts для сравнения использован тот же список без пустых строк, который отправляется. Остальные продуктовые файлы попытки 1 не менялись.
- T3 isolation/cleanup/permission evidence: WithCluster, локальные Unix-сокеты, сверка каталога, удаление временных БД и локальная подмена Telegram как в попытке 1. Запреты соблюдены, git diff --check чист. Кандидатов reuse нет.
- skipped probes or gaps (if any): физические устройства отложены оператором.

Далее /verify TASK-015-T3-FT-001-W5, затем повтор /red-verify.
