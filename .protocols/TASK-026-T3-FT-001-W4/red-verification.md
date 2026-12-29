---
description: "Независимая семантическая проверка списков аккаунтов в админке."
status: active
---
# Red Verification — TASK-026-T3-FT-001-W4

## Semantic target
- [Попытка 1](handoff.md), [карточка и прямые нормативные ссылки](../../.memory-bank/tasks/TASK-026-T3-FT-001-W4.task.json), REQ-043/044 и [FT-001-AC-020](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-020). Администратор открывает выбранную группу своего окружения с первой страницы и видит до 50 ID RODNIK со временем маячка или прочерком.
- [Служебный доступ](../../.memory-bank/contracts/resource-access.md#служебный-доступ), [окно онлайна](../../.memory-bank/domains/account-access.md#последний-маячок), [API](../../.memory-bank/contracts/http-api.md#админка) и [поведение Vue](../../.memory-bank/architecture/frontend-architecture.md#админка). Для каждого чтения действуют права и состав группы на момент запроса.

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md) дала PASS. Сверены [результаты Go](../../.tasks/TASK-026-T3-FT-001-W4/verify-postgres.log), [Playwright](../../.tasks/TASK-026-T3-FT-001-W4/verify-browser.log), [отказы при смене сеанса](../../.tasks/TASK-026-T3-FT-001-W4/verify-browser-extra.log), исходники этих проверок и [сборка](../../.tasks/TASK-026-T3-FT-001-W4/verify-gates.log). Подтверждены порядок числовых ID, 50+1 и 50+50+1 при неизменном наборе, точная граница 360 секунд, разделение БД, пустые ответы на отказ, очистка списка и сводки при выходе.
- Прослежен путь от backend/rodnik.openapi.yaml и access_http.gen.go через admin_http.go, requireAdmin и list_accounts.go до [sqlc](../../backend/access/list_accounts.sql). Права проверяет «Доступ». Для total и строк используется один запрос к accounts, без семейных данных и служебных записей. Фильтр предшествует LIMIT и OFFSET. [AccountList.vue](../../frontend/src/admin/AccountList.vue) отменяет предыдущую загрузку при новом выборе, [AdminSignIn.vue](../../frontend/src/admin/AdminSignIn.vue) снимает список при потере доступа.
- Дополнительная независимая проверка Playwright во временном каталоге прошла, 1 из 1. Воспроизведение через frontend/browser-site.ts и TestCountsBrowser на сборке AdminSignIn-CeglR9Xa.js с LIST_SIZE=101, COUNTS_TIME=0 и отдельными контекстами Chromium. Задержан настоящий ответ 200 второй страницы зарегистрированных с первым ID 51. После выбора «Онлайн» клавишей Enter и доставки старого ответа остались 50 нечётных ID от 1 до 99.
- Из пользовательского контекста ID 2 отправлен POST маячка с X-Rodnik между страницами. На второй странице онлайн получены 99 и 101, переход дальше недоступен. Повторный GET сводки дал 52 из 101. Повторный выбор «Онлайн» вернул первые 50 строк от 1 до 97, включая ID 2 со временем 12:30:00 UTC.
- Только вымышленные записи, временная служебная пара, локальный TLS с блокировкой сторонних запросов. testpostgres.WithCluster и Open обеспечили отдельный PostgreSQL на приватном Unix-сокете с проверкой data_directory. После остановки проверено отсутствие каталога. Физические устройства отложены владельцем.

## Admitted findings
- none

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
- [Итоговый отчёт](../../.tasks/TASK-026-T3-FT-001-W4/TASK-026-T3-FT-001-W4-S-RED-VERIFY-final-report-docs-01.md).
- Решение о закрытии TASK-026-T3-FT-001-W4 принимает /autopilot. Статус и общая контрольная точка не менялись.
- Resume route — n/a.
