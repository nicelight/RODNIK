---
description: Независимая проверка начала дерева при пересечении запросов с двух устройств.
status: active
---
# Red Verification — TASK-007-T3-FT-001-W2

## Semantic target
- [Попытка 1](context.md), [FT-001-AC-013](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-013), REQ-001, REQ-026, REQ-028. После самостоятельной регистрации одна карточка доступна с обоих устройств и закрыта от других семей.
- [Начало дерева](../../.memory-bank/domains/family-tree.md#начало-дерева), [доступ](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие), [HTTP](../../.memory-bank/contracts/http-api.md#семейное-дерево). Весь набор данных фиксируется вместе. Повтор сохраняет идентичность и исходные сведения.

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md) дала VERDICT: PASS. Сверены [вывод Go, генерации, сборок и Playwright](../../.tasks/TASK-007-T3-FT-001-W2/verify-gates.log), [сверка двух семей](../../.tasks/TASK-007-T3-FT-001-W2/verify-founders.log), снимки [телефона](../../.tasks/TASK-007-T3-FT-001-W2/phone.png) и [компьютера](../../.tasks/TASK-007-T3-FT-001-W2/desktop.png).
- В [изменённых файлах](progress.md#изменённые-файлы) прослежен путь от Vue и Fetch через общий OpenAPI до pgx и sqlc. [Дерево](../../backend/tree/start_tree.go) ведёт транзакцию. [Доступ](../../backend/access/tree_membership.go) блокирует запись аккаунта и определяет привязку по сеансу. Повтор возвращает ID без перезаписи. GET читает семейные данные по проверенному членству в одном снимке БД.
- [Дополнительная проверка](../../.tasks/TASK-007-T3-FT-001-W2/red_tree_overlap_test.go) через stageRoutes и [вывод](../../.tasks/TASK-007-T3-FT-001-W2/red-overlap.log). На одноразовом PostgreSQL задержал INSERT привязки на телефоне и дождался блокировки второго POST на том же аккаунте. Параллельный GET показал null. После отмены первого запроса обработчик вернул 503, второй POST прошёл. С нового подключения найдено по одной записи в пяти таблицах. Сохранилось имя из завершённого запроса. Поздний повтор с телефона вернул те же ID, GET показал то же имя. Другой аккаунт получил пустой 403.
- Только вымышленные данные, локальные вызовы, testpostgres.WithCluster и Open. Удаление кластера подтверждено. Для повтора из корня проекта применить временный Go overlay.

```bash
source /tmp/rodnik-tools.AuyyRwy2/env
T=TASK-007-T3-FT-001-W2
overlay=$(mktemp)
printf '{"Replace":{"%s/backend/cmd/rodnik/red_tree_overlap_test.go":"%s/.tasks/%s/red_tree_overlap_test.go"}}' "$PWD" "$PWD" "$T" > "$overlay"
GOPROXY=off go -C backend test -overlay "$overlay" -count=1 -v -run '^TestRedTreeOverlap$' ./cmd/rodnik
```

## Admitted findings
- none

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
- [Отчёт](../../.tasks/TASK-007-T3-FT-001-W2/TASK-007-T3-FT-001-W2-S-RED-VERIFY-final-report-docs-01.md).
- Оркестратору /autopilot закрыть TASK-007-T3-FT-001-W2 по итогам обеих проверок.
- Resume route: n/a
