---
description: Проверка сводки администратора и отзыва доступа в нескольких вкладках.
status: active
---
# Red Verification — TASK-025-T3-FT-001-W3

## Semantic target
[Попытки 1 и 2](context.md), [карточка и прямые спецификации](../../.memory-bank/tasks/TASK-025-T3-FT-001-W3.task.json), REQ-043/044, [FT-001-AC-019](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-019). Два числа для администратора своего окружения. При потере доступа [админка убирает данные](../../.memory-bank/architecture/frontend-architecture.md#админка). Переходы и списки относятся к TASK-026.

## Попытка 1 — история

### Evidence and adversarial coverage
- Сверены [ход реализации](progress.md), [VERDICT: PASS](verification.md), [сборки и генерация](../../.tasks/TASK-025-T3-FT-001-W3/verify-gates.log), [Go и PostgreSQL](../../.tasks/TASK-025-T3-FT-001-W3/verify-postgres.log) и [браузер](../../.tasks/TASK-025-T3-FT-001-W3/verify-browser.log). Маршрут OpenAPI и типы Fetch соответствуют ответу. [Проверка прав](../../backend/access/account_counts.go) и [SQL](../../backend/access/account_counts.sql) используют одно время, оба числа читаются одним запросом из accounts. Подтверждены 2 / 3, 1 / 3 и возврат к 2 / 3, две БД, отказ обычному и чужому сеансу.
- [Дополнительная проверка HTTP](../../.tasks/TASK-025-T3-FT-001-W3/red_counts_sessions_test.go) с локальным подтверждением Telegram. До регистрации 0 / 0, после регистрации и повторного входа 0 / 1. После двух маячков и выхода с обоих устройств 1 / 1 на 359-й секунде с последнего маячка, 0 / 1 на 360-й. Перечитаны метка и два отозванных сеанса. Отзыв одного служебного сеанса сохранил доступ второго. [Результаты](../../.tasks/TASK-025-T3-FT-001-W3/red-counts-sessions.log).
- [Проверка двух вкладок Chromium](../../.tasks/TASK-025-T3-FT-001-W3/red-counts-tabs.mjs) воспроизвела дефект дважды. [Лог повторного запуска](../../.tasks/TASK-025-T3-FT-001-W3/red-counts-tabs.log) и [снимок первой вкладки после выхода](../../.tasks/TASK-025-T3-FT-001-W3/red-after-logout.png). Применены одноразовые кластеры testpostgres с проверкой data_directory, тестовые данные, локальный HTTPS и блокировка сторонних адресов в браузере. Удаление кластеров подтверждено. Физические проверки отложены.

Для повтора на собранном frontend/dist-stage из корня

```bash
source /tmp/rodnik-tools.AuyyRwy2/env
out="$PWD/.tasks/TASK-025-T3-FT-001-W3"
work=$(mktemp -d)
printf '{"Replace":{"%s/backend/access/red_counts_sessions_test.go":"%s/red_counts_sessions_test.go"}}\n' "$PWD" "$out" > "$work/overlay"
export GOPROXY=off
go -C backend test -overlay="$work/overlay" -count=1 -v ./access -run '^TestRedCountsSessions$'
go -C backend test -c ./access -o "$work/access.test"
(cd frontend && node "$out/red-counts-tabs.mjs" "$work/access.test" "$work/after-logout.png")
```

### Admitted findings
В двух вкладках одного профиля открыта сводка 0 / 3. Во второй нажатие «Выйти» даёт 204, данные исчезают в этой вкладке. У первой при возврате фокуса по-прежнему видны оба числа, хотя прямой GET из этого профиля уже даёт 401 без тела. Перезагрузка скрывает сводку. [AdminSignIn.vue](../../frontend/src/admin/AdminSignIn.vue) проверяет доступ при открытии и входе, при выходе сбрасывает только локальный counts. Ранее загруженная статистика остаётся видна после завершения общего сеанса.

Итог попытки 1 — `semantic-fail`. Исправление поручено исполнителю TASK-025 в прежних границах с повтором обеих проверок.

## Попытка 2

### Evidence and adversarial coverage
- Сверены [повтор реализации](progress.md#попытка-2), [handoff](handoff.md), [функциональная проверка](verification.md#попытка-2), [генерация и сборки](../../.tasks/TASK-025-T3-FT-001-W3/verify2-gates.log), [PostgreSQL](../../.tasks/TASK-025-T3-FT-001-W3/verify2-postgres.log), [браузер](../../.tasks/TASK-025-T3-FT-001-W3/verify2-browser.log) и [задержанный ответ](../../.tasks/TASK-025-T3-FT-001-W3/verify2-delayed.log). Правила отбора и проверка прав прежние. Два числа в одном SQL, изоляция баз, 359/360 секунд и отказы без тела подтверждены. [Экран](../../frontend/src/admin/AdminSignIn.vue) по сигналу выхода сбрасывает данные и игнорирует старые ответы. При возврате фокуса с открытой сводкой повторно проверяет доступ.
- По командам выше [повторил обе независимые проверки](../../.tasks/TASK-025-T3-FT-001-W3/red2-counts.log). Повторный вход сохранил одного пользователя, после двух выходов онлайн изменился с 1 до 0 ровно через 360 секунд после последнего маячка. В Chromium до выхода в обеих вкладках 0 / 3. После выхода во второй получены 204 и пустой 401, оба экрана без чисел до перезагрузки.
- [Дополнительный сценарий](../../.tasks/TASK-025-T3-FT-001-W3/red2-relogin.mjs) запущен после сборки той же командой из корня `(cd frontend && node "$out/red2-relogin.mjs" "$work/access.test")`. [Результат](../../.tasks/TASK-025-T3-FT-001-W3/red2-relogin.log) — отдельный профиль сохранил служебный доступ. После выхода в соседней вкладке, маячка пользователя и нового входа первая показала 1 / 3. Доставка задержанного ответа 0 / 3 от прежнего сеанса сохранила 1 / 3, вторая вкладка осталась на форме входа.
- Только локальный HTTPS, заблокированы сторонние адреса, использованы вымышленные данные и отдельные testpostgres с проверкой data_directory. Удаление кластеров подтверждено. Физические устройства отложены по плану.

## Admitted findings
Существенных нарушений в попытке 2 не обнаружено.

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
[Актуальный отчёт](../../.tasks/TASK-025-T3-FT-001-W3/TASK-025-T3-FT-001-W3-S-RED-VERIFY-final-report-docs-01.md). Оркестратору /autopilot можно закрыть TASK-025 по результатам второй попытки.
