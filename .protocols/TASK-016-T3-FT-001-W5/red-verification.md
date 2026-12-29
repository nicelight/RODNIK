---
description: Независимая проверка поиска родственника, попытка 2.
status: active
---
# Red Verification — TASK-016-T3-FT-001-W5

## Semantic target
- FT-001-AC-016, REQ-001/026/027, [карточка](../../.memory-bank/tasks/TASK-016-T3-FT-001-W5.task.json), попытка 2. По любому записанному варианту открыть соответствующего человека в своём дереве, в том числе за границей видимых ветвей.
- [Человек и карточка](../../.memory-bank/domains/family-tree.md), [контракт поиска](../../.memory-bank/contracts/http-api.md#семейное-дерево), [проверка прав](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие) и [потеря доступа](../../.memory-bank/architecture/frontend-architecture.md#редактирование-карточки).

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md#попытка-2) прошла. Проверены [прогон 2](../../.tasks/TASK-016-T3-FT-001-W5/verified-attempt2.log) и [открытая карточка](../../.tasks/TASK-016-T3-FT-001-W5/verified-card.log). Оба написания приводят к c-c, чужая семья исключена. В двух вкладках отказ действующего маячка закрывает поиск и карточку до доставки уведомления. Поздний ответ поиска их не возвращает, отказ прежнего маячка не закрывает новый сеанс.
- Прослежены сгенерированные маршруты Go и типы Fetch, FindRelative → ForTreeRead → MatchingCards. В общей транзакции только для чтения проверяются сеанс, членство, привязка и запрошенное дерево. Выборка ограничена разрешённым деревом, EXISTS сохраняет отдельные ID тёзок и исключает дубли по вариантам. На клиенте сверены RelativeSearch, выбор по ID и ревизии в FamilyTree, сброс при смене сеанса в TelegramSignIn, AdminSignIn и presenceHeartbeat.
- [Независимая проба](../../.tasks/TASK-016-T3-FT-001-W5/red-search.spec.ts.txt), [результат](../../.tasks/TASK-016-T3-FT-001-W5/red-search.log). После открытия экрана через POST добавлены два родителя «Фарид» с разными вариантами и повторением основного имени. На экране две строки. Нажатие каждой выбирает именно её personId. Вариант «Farid + % & #» даёт одну карточку. Доставка удержанного ответа с двумя строками после нового поиска оставляет верный выбор. Данные дерева через GET до и после поиска совпали.
- Для повтора при собранном stage в тестовой копии frontend сохранить пробу как red-search.spec.ts и выполнить `./node_modules/.bin/playwright test red-search.spec.ts --workers=1 --reporter=list`. Пройдено в Chromium с профилем Pixel 5. Локальный HTTPS, вымышленная семья и тестовый Telegram, сторонние запросы заблокированы. WithCluster с проверкой data_directory через pgx, остановка и удаление одноразового кластера подтверждены. Физические устройства отложены оператором.

## Admitted findings
- none

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
- [Отчёт](../../.tasks/TASK-016-T3-FT-001-W5/TASK-016-T3-FT-001-W5-S-RED-VERIFY-final-report-docs-01.md).
- Решение о закрытии TASK-016-T3-FT-001-W5 у /autopilot. Статус и общий checkpoint не менялись.
- Resume route: n/a.
