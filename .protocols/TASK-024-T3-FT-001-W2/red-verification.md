---
description: Независимая проверка маячков при отзыве сеанса.
status: active
---
# Red Verification — TASK-024-T3-FT-001-W2

## Semantic target
- [Попытка 1](context.md), [карточка](../../.memory-bank/tasks/TASK-024-T3-FT-001-W2.task.json), REQ-044, [FT-001-AC-018](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-018). Сайт отправляет маячок при входе или открытии с действующим сеансом, затем раз в пять минут до выхода.
- [Контракт POST](../../.memory-bank/contracts/http-api.md#маячки), [правила сеанса](../../.memory-bank/contracts/resource-access.md#серверные-сеансы), [последняя отметка](../../.memory-bank/domains/account-access.md#последний-маячок). Только «Доступ» обновляет одну отметку по серверным часам без продления сеанса и пересчёта. Статистика и списки относятся к AC-019 и AC-020.

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md) дала VERDICT: PASS. Сверены [404 до реализации](../../.tasks/TASK-024-T3-FT-001-W2/red-go.log), [отсутствие первых запросов](../../.tasks/TASK-024-T3-FT-001-W2/red-web.log), [генерация, сборки, SQL и проверка двух вкладок](../../.tasks/TASK-024-T3-FT-001-W2/verify-gates.log).
- [Компонент входа](../../frontend/src/access/TelegramSignIn.vue) вызывает [usePresenceHeartbeat](../../frontend/src/access/presenceHeartbeat.ts) на уровне сеанса. В двух вкладках видны POST на 0, 300 и 600 с, переход к карточке сохранил интервал, при перезагрузке отправлен один дополнительный запрос. Выход остановил обе вкладки. [Повтор в Chromium](../../.tasks/TASK-024-T3-FT-001-W2/verify-browser.log) подтвердил интервал при сбое сети, остановку после 401 и отсутствие маячков в админке.
- Прослежен путь от [OpenAPI](../../backend/rodnik.openapi.yaml) и типов Fetch через [middleware](../../backend/access/telegram_http.go) к [операции](../../backend/access/record_heartbeat.go) и [sqlc](../../backend/access/record_heartbeat.sql). Сверены отказ без X-Rodnik, служебный сеанс, подмена времени и ID, исходная граница срока, миграция и чтение после перезапуска. [Две временные БД](../../.tasks/TASK-024-T3-FT-001-W2/verify-postgres.log) подтвердили сохранение более поздней отметки при конкурирующих записях с разных устройств.
- [Независимая проба](../../.tasks/TASK-024-T3-FT-001-W2/red_heartbeat_logout_test.go) задержала завершение штатного SignOut в транзакции. В обоих прогонах pg_stat_activity подтвердил ожидание блокировки обновлением маячка. При откате выхода на пятой минуте POST и GET сеанса вернули 204. При фиксации выхода на десятой минуте оба вернули 401, отметка осталась на пятой минуте. Срок +1 час сохранился. [Журнал](../../.tasks/TASK-024-T3-FT-001-W2/red-heartbeat-logout.log) подтверждает удаление одноразового кластера testpostgres с отдельным сокетом и проверкой data_directory. Только локальные вымышленные данные и управляемые часы.

Для повтора из корня проекта

```bash
source /tmp/rodnik-tools.AuyyRwy2/env
out="$PWD/.tasks/TASK-024-T3-FT-001-W2"
overlay=$(mktemp)
printf '{"Replace":{"%s/backend/access/red_heartbeat_logout_test.go":"%s/red_heartbeat_logout_test.go"}}\n' "$PWD" "$out" > "$overlay"
GOPROXY=off go -C backend test -overlay="$overlay" -count=1 -v ./access -run '^TestRedHeartbeatLogout$'
unlink "$overlay"
```

## Admitted findings
- none

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
- [Отчёт](../../.tasks/TASK-024-T3-FT-001-W2/TASK-024-T3-FT-001-W2-S-RED-VERIFY-final-report-docs-01.md).
- Оркестратору /autopilot закрыть TASK-024-T3-FT-001-W2 по итогам обеих проверок.
- Resume route: n/a
