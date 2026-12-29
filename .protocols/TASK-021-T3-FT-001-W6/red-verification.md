---
description: Проверка изоляции семей и отключения тестовых сеансов на stage.
status: active
---
# Red Verification — TASK-021-T3-FT-001-W6

## Semantic target
Попытка 1, [TASK-021-T3-FT-001-W6](../../.memory-bank/tasks/TASK-021-T3-FT-001-W6.task.json), REQ-026. Изоляция семей в FT-001-AC-003, 013 и 016. [Подготовка](../../.memory-bank/contracts/resource-access.md#подготовка-тестовых-семей-на-stage) сохраняет уже внесённые изменения. [Тестовый вход](../../.memory-bank/contracts/resource-access.md#тестовый-вход-на-stage) даёт обычный сеанс, включая [правила отзыва](../../.memory-bank/contracts/resource-access.md#серверные-сеансы).

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md) прошла. Сверены [RED](../../.tasks/TASK-021-T3-FT-001-W6/baseline.txt), [Playwright](../../.tasks/TASK-021-T3-FT-001-W6/browser.log), TestStageFamilies, TestStageUpgrade и stage-sign-in.spec.ts. Проверки с отключённым входом касались новой попытки входа.
- Прослежены Compose, Go -stage, миграция 00006, транзакция Дерева и PrepareStageMember, OpenAPI, форма Vue и выдача сеанса. Участники идентифицируются по позиции и логину. Миграция не создаёт семьи. У каждого владельца записи своя операция в общей транзакции.
- Независимая проба после source /tmp/rodnik-tools.AuyyRwy2/env и GOPROXY=file://$GOPATH/pkg/mod/cache/download. Собраны go -C backend test -c для ./access и ./cmd/rodnik. Из backend/access запущены TestBrowserCluster и последовательно три TestAdminBrowser с одним проверенным RODNIK_TEST_SOCKET. Только временные настройки и HTTPS 127.0.0.1, без Telegram и внешних обращений. testpostgres.WithCluster, отдельный Unix-сокет и сверка SHOW data_directory до миграций. Удаление каталога после остановки проверено.
- Первый запуск с 16 случайными логинами и общим паролем. Участникам 1 и 9 через собственные сеансы заданы имя «Ҷамшед» и вариант «Джамшед». Поиск по варианту в каждой семье вернул только своего человека. Оба POST /api/tree/links с ребёнком из другой семьи дали пустой 403. В card_name_history две строки.
- Второй запуск на той же БД без STAGE_LOGINS и STAGE_PASSWORD по [инструкции](../../.memory-bank/runbooks/stage-server.md#тестовые-семьи). Повторный POST /api/access/stage с прежней парой дал 404. С cookie первого участника GET /api/access/session и POST /api/access/heartbeat дали 204, GET /api/tree вернул 200 и восемь карточек. PATCH /api/tree/cards/{id} своей карточки с ревизией 2 и именем «Амина» дал 200. В истории три строки.
- При третьем запуске с исходными настройками новый вход открыл «Амина», ревизия 3. Все изменения выполнены через штатный API, SQL использован только для чтения.

## Admitted findings
Отключённый способ входа сохраняет доступ по ранее выданному ключу. [initializeStage](../../backend/cmd/rodnik/stage.go#L60) отключает выдачу новых сеансов. [CurrentAccount](../../backend/access/telegram_sign_in.sql), [LockFounder](../../backend/access/tree_membership.sql) и [UpdateLastHeartbeat](../../backend/access/record_heartbeat.sql) продолжают принимать сохранённый сеанс. По правилу «Отзыв» при каждом обращении проверяется, что вход через привязку по-прежнему разрешён. Нарушение допускает чтение и запись после отключения тестового входа.

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-fail

## Owner handoff
- [Отчёт](../../.tasks/TASK-021-T3-FT-001-W6/TASK-021-T3-FT-001-W6-S-RED-VERIFY-final-report-docs-01.md). Статус и checkpoint остаются у /autopilot.
- Рекомендую /autopilot вернуть TASK-021 на исправление проверки тестовых сеансов. После исправления повторить /verify и /red-verify с перезапуском на той же БД.
