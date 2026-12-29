---
description: Независимая проверка прав и срока действия служебного сеанса.
status: active
---
# Red Verification — TASK-023-T3-FT-001-W2

## Semantic target
- [Попытка 1](context.md), REQ-043, [FT-001-AC-017](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-017). Ссылка открывает форму. Для служебного экрана нужен действующий сеанс администратора своего окружения.
- [Служебный доступ](../../.memory-bank/contracts/resource-access.md#служебный-доступ), [хранение](../../.memory-bank/domains/account-access.md#служебные-записи), [передача сеанса](../../.memory-bank/contracts/http-api.md#передача-сеанса). Служебная пара задана вне БД. Сеанс не создаёт семейных прав. Отзыв и срок проверяет «Доступ». Счётчики и списки вынесены в AC-019 и AC-020.

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md) дала VERDICT: PASS. Сверены [первоначальный 404](../../.tasks/TASK-023-T3-FT-001-W2/red.log), [успешный вход, отказы между окружениями и обязательные команды](../../.tasks/TASK-023-T3-FT-001-W2/verify-gates.log), [сохранность семьи](../../.tasks/TASK-023-T3-FT-001-W2/verify-admin.log), [настройки Compose и сборка](../../.tasks/TASK-023-T3-FT-001-W2/verify-environment.log), [прямой вход и перезапуск в Playwright](../../.tasks/TASK-023-T3-FT-001-W2/verify-smoke.log).
- По [изменениям](progress.md#изменения) прослежен путь от [формы](../../frontend/src/admin/AdminSignIn.vue) через Fetch, общую схему OpenAPI, сгенерированный маршрут и [обработчик](../../backend/access/admin_http.go) до [проверки прав](../../backend/access/admin_sign_in.go) и [запросов sqlc](../../backend/access/admin_sign_in.sql). Экран открывается после GET с 204. Служебный сеанс хранится отдельно в местной БД. Дерево требует обычного аккаунта. Настройки stage соответствуют [описанию запуска](../../.memory-bank/runbooks/stage-server.md#служебный-вход).
- [Независимая проверка](../../.tasks/TASK-023-T3-FT-001-W2/red_admin_sessions_test.go) через HTTP-обработчики Go, управляемые часы и [вывод](../../.tasks/TASK-023-T3-FT-001-W2/red-admin-sessions.log). Два входа создали разные сеансы. Два одновременных выхода с первым ключом вернули 204 и 401. Далее первый ключ получил 401, второй 204. Вход 30 ноября истёк 29 февраля в тот же час. За микросекунду до срока GET вернул 204, на границе 401. Проверены пустые ответы и no-store. В БД остались два исходных срока, один отзыв и ноль аккаунтов.
- Локально, вымышленные данные, testpostgres.WithCluster и Open, отдельный сокет с проверкой data_directory. Удаление кластера подтверждено. Для повтора из корня проекта

```bash
source /tmp/rodnik-tools.AuyyRwy2/env
out="$PWD/.tasks/TASK-023-T3-FT-001-W2"
overlay=$(mktemp)
printf '{"Replace":{"%s/backend/access/red_admin_sessions_test.go":"%s/red_admin_sessions_test.go"}}\n' "$PWD" "$out" > "$overlay"
GOPROXY=off go -C backend test -overlay="$overlay" -count=1 -v ./access -run '^TestRedAdminSessions$'
unlink "$overlay"
```

## Admitted findings
- none

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
- [Отчёт](../../.tasks/TASK-023-T3-FT-001-W2/TASK-023-T3-FT-001-W2-S-RED-VERIFY-final-report-docs-01.md).
- Оркестратору /autopilot закрыть TASK-023-T3-FT-001-W2 по итогам обеих проверок.
- Resume route: n/a
