# FT-035 · /autopilot · 2027-01-01

STATE: SUCCESS

[План](../../.memory-bank/tasks/plans/IMPL-FT-035.md) · [Очередь](../../.memory-bank/tasks/index.json). Только разработка и локальная проверка настроек. Сборки без публикации. По решению владельца повторять функциональные сценарии для каждого оттенка не нужно. Реализация Astra 6.3 medium, независимые проверки Sol 6.2 xhigh. Ревизия 2, [независимое ревью](../../.tasks/TASK-MB-REVIEW-TASKS-PLAN/TASK-MB-REVIEW-TASKS-PLAN-S-TASKS-FT-035-final-report-docs-01.md) APPROVE.

- max_retries_per_task: 2, TASK-041 — 1 повтор
- max_consecutive_failures: 3, подряд 0
- max_open_blockers: 3, открыто 0
- current task: none
- current stage: wave-boundary
- last durable child verdict/handoff: [FT-035](../../.memory-bank/features/FT-035-user-settings.md) и [REQ-046](../../.memory-bank/requirements.md#traceability-rtm) verified. Обе задачи закрыты после /verify и /red-verify. [Сравнение на ПК и TECNO](../../.tasks/FT-035/performance/comparison.md) поддерживает окно. На TECNO проверена версия до правок шрифта и фокуса. После них выполнены целевые проверки на ПК. Telegram BackButton проверен с имитацией адаптера, сквозная приёмка остаётся за выпуском Mini App. /mb-doctor --strict без ошибок и предупреждений.
- next action: none

# FT-003 · /autopilot · 2026-12-30

STATE: SUCCESS

Все четыре карточки FT-003 закрыты. [Первый прогон](../../.tasks/FT-003/final-local-checks/summary.md) выявил сбой ожидания в Go-тесте TASK-039 и `ENOSPC` при запуске smoke с шестью воркерами. Astra 6.3 medium исправил одно ожидание. [Итоговый прогон](../../.tasks/FT-003/final-local-checks/final/summary.md) Sol 6.2 xhigh подтвердил Go/PostgreSQL и единый smoke 32/32 с двумя воркерами. Vitest 19/19, tree 28/28, генерация и сборки применимы по совпавшим исходникам.

При повторной диагностике `git diff --check` и `mb-doctor --strict` прошли. Доказательства приёмки связаны с критериями карточек и [согласованным порядком проверки](../FT-003/plan.md). Коммит `b82af72` удалил из текущего дерева 43 временных файла, попавших в локальный коммит `19f23ec`.

- max_retries_per_task: 2, использовано 0
- max_consecutive_failures: 3, подряд 0
- max_open_blockers: 3, открыто 0
- current task: none
- current stage: wave-boundary
- last durable child verdict/handoff: /mb-sync FT-003 завершён. Все четыре карточки done, [FT-003](../../.memory-bank/features/FT-003-family-relationships.md) и пять её строк [RTM](../../.memory-bank/requirements.md#traceability-rtm) verified. [Семантический итог FT-003](../../.tasks/FT-003/FT-003-S-RED-VERIFY-final-report-docs-01.md) — semantic-pass, включая T2. Сквозные проверки таймлайна и архива закреплены за их функциями.
- next action: none

# FT-002 · /autopilot · 2026-12-30

STATE: SUCCESS

Владелец остановил дублирующий тред и поручил продолжить в текущем. Возобновление началось с проверки TASK-028. [Исходный локальный прогон](../../.tasks/FT-002/final-local-checks/summary.md) содержит обнаруженные сбои. [Итоговый прогон](../../.tasks/FT-002/final-local-checks/final/summary.md) подтвердил smoke 29/29, tree 25/25, Vitest 15/15, генерацию и сборки. Результаты полного Go/PostgreSQL применимы к итоговому коду после побайтовой сверки backend. Все восемь карточек закрыты с независимыми PASS и semantic-pass.

При повторной диагностике `git diff --check` и `mb-doctor --strict` прошли. Доказательства приёмки связаны с критериями карточек и [согласованным порядком проверки](../FT-002/plan.md#решение-владельца-2026-12-29).

Объём: восемь T3-карточек FT-002 из [реестра](../../.memory-bank/tasks/index.json). На старте 028/029 в работе, 030–035 запланированы с уже реализованным кодом. Foundation TASK-005 закрыт, ревизия Backbone и плана 2. Порядок закрытия последовательный. Проверки выполняет Sol 6.2 xhigh в независимых контекстах, исправления при подтверждённой необходимости — Astra 6.3 medium. Общий локальный прогон повторно используется как доказательство по карточкам. HEAD 73a1b6a включает исходники проверяемого дерева a50f5e8 (локальный коммит 680a900).

- max_retries_per_task: 2, TASK-029 — 1 повтор, TASK-030 — первый повтор после воспроизведённого отзыва другой ссылки
- max_consecutive_failures: 3, подряд 0
- max_open_blockers: 3, открыто 0. Владелец подтвердил продолжение без расширения сценария точного отзыва на случай, когда сохранился только URL. Для приёмки достаточно ID из полного сообщения.
- current task: none
- current stage: wave-boundary
- last durable child verdict/handoff: /mb-sync FT-002 завершён. [FT-002](../../.memory-bank/features/FT-002-tree-invitation.md) и семь её строк [RTM](../../.memory-bank/requirements.md#traceability-rtm) verified. Все восемь карточек done. [Итоговые результаты](../../.tasks/FT-002/final-local-checks/final/summary.md).
- next action: none

# FT-001 · /autopilot · 2026-12-29

Результат: SUCCESS

[Foundation W1](../TASK-005-T3-FT-000-W1/handoff.md) завершён, [итоговая задача](../../.memory-bank/tasks/TASK-005-T3-FT-000-W1.task.json) закрыта. [План](../../.memory-bank/tasks/plans/IMPL-FT-001.md) и [Backbone](../../.memory-bank/spec-backbone.md#global-backbone-status) на ревизии 2. [Ревью плана с учётом TASK-027](../../.tasks/TASK-MB-REVIEW-TASKS-PLAN/TASK-MB-REVIEW-TASKS-PLAN-S-TASKS-FT-001-final-report-docs-01.md) APPROVE. mb-doctor --strict прошёл.

Последовательно, свежие контексты. Реализация — Astra 6.3 medium, независимые проверки — Astra 6.3 high, исследование и простые операции — Sol 6.2 high. По решению владельца все проверки на физических устройствах в FT-001 отложены. Мобильные сценарии и замеры в браузерной эмуляции сохраняются. Фактическая скорость и плавность на телефоне не оценены. Только локальные проверки с вымышленными данными, без выкладки.

## Решения и лимиты

Оба вопроса закрыты владельцем. [TASK-021](../../.memory-bank/contracts/resource-access.md#подготовка-тестовых-семей-на-stage) — внутренняя подготовка только на stage без HTTP. [TASK-015](../../.memory-bank/contracts/http-api.md#прямая-правка-имени) — до FT-009 только прямая правка, при необходимости согласования объяснить и сохранить ввод без отправки.

- max_retries_per_task: 2, см. попытки ниже
- max_consecutive_failures: 3, подряд 0
- max_open_blockers: 3, открыто 0


## История повторов

Все исправления проверены. Для каждой задачи указано число повторов после первой попытки.

- [TASK-009-T2-FT-001-W3](../../.memory-bank/tasks/TASK-009-T2-FT-001-W3.task.json) — 1 из 2.
- [TASK-010-T3-FT-001-W4](../../.memory-bank/tasks/TASK-010-T3-FT-001-W4.task.json) — 1 из 2.
- [TASK-011-T2-FT-001-W4](../../.memory-bank/tasks/TASK-011-T2-FT-001-W4.task.json) — 1 из 2.
- [TASK-012-T2-FT-001-W4](../../.memory-bank/tasks/TASK-012-T2-FT-001-W4.task.json) — 1 из 2.
- [TASK-013-T2-FT-001-W4](../../.memory-bank/tasks/TASK-013-T2-FT-001-W4.task.json) — 1 из 2.
- [TASK-015-T3-FT-001-W5](../../.memory-bank/tasks/TASK-015-T3-FT-001-W5.task.json) — 1 из 2.
- [TASK-016-T3-FT-001-W5](../../.memory-bank/tasks/TASK-016-T3-FT-001-W5.task.json) — 1 из 2.
- [TASK-021-T3-FT-001-W6](../../.memory-bank/tasks/TASK-021-T3-FT-001-W6.task.json) — 1 из 2.
- [TASK-022-T2-FT-001-W7](../../.memory-bank/tasks/TASK-022-T2-FT-001-W7.task.json) — 2 из 2.
- [TASK-025-T3-FT-001-W3](../../.memory-bank/tasks/TASK-025-T3-FT-001-W3.task.json) — 1 из 2.

В TASK-009 уточнение метода после второй попытки не потребовало повторной реализации. Владелец отложил все проверки на физических устройствах. [План](../../.memory-bank/tasks/plans/IMPL-FT-001.md#проверка) и целевые сценарии согласованы.

[Первая сквозная проверка FT-001](../../.tasks/FT-001/FT-001-before-TASK-027-c29e111.md) выявила нарушение AC-011/015/016 после переноса группы за нижний край. В TASK-027 исправили обе вертикальные границы без изменения объёма функции. После исправления все 16 переходов на двух масштабах прошли. [Повторная проверка](../../.tasks/FT-001/FT-001-S-RED-VERIFY-final-report-docs-01.md) — semantic-pass.

Решение /autopilot по FT-001 — lifecycle verified. Все критерии подтверждены в принятом объёме разработки. [Итоговый прогон](../../.tasks/FT-001/final-checks/summary.md) и повторное семантическое ревью прошли. Физические устройства отложены владельцем.

[Функция](../../.memory-bank/features/FT-001-first-family-tree.md#semantic-verification) и все 13 строк [RTM](../../.memory-bank/requirements.md#traceability-rtm) синхронизированы. mb-doctor --strict — 0 ошибок и предупреждений. Открытых решений нет. Возобновление не требуется. Реального входа через Telegram и выкладки на stage не проводили. В мобильной эмуляции отмечались пропуски кадров.

## Очередь

[Реестр](../../.memory-bank/tasks/index.json) · 22 done из 22 (21 по плану и одна коррекция).

- current task: none
- current stage: wave-boundary
- last durable child verdict/handoff: /mb-sync FT-001 · verified, .tasks/FT-001/final-checks/summary.md · PASS, mb-doctor --strict PASS
- next action: none
