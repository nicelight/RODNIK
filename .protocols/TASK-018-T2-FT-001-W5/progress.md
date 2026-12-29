# Progress — TASK-018-T2-FT-001-W5

## Current status
- state: verifying
- last update: 2026-12-29

## What was done
После записи in_progress измерено исходное поведение. В frontend/src/tree/FamilyTree.vue общая очередь кнопок и колеса накапливает приращения по ID из выбора на момент события. Ctrl передаёт только один ID подвижного портрета. Используются прежние requestAnimationFrame и portraitScale из treeZoom.ts без изменений расчёта. Изменены frontend/group-resize.spec.ts, дополнительно frontend/src/tree/treeZoom.test.ts для Vitest и frontend/package.json для включения в test:tree. Жёстких ограничений путей в карточке нет, запрещённые области не затронуты. Только состояние экрана по AD-002, без изменений API, БД и семейных записей.

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): [FT-001-AC-010](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-010), REQ-039 и REQ-041.
- RED command/probe: из frontend после npm run build:stage запущен ./node_modules/.bin/playwright test group-resize.spec.ts --reporter=list
- RED observation and evidence: [red.log](../../.tasks/TASK-018-T2-FT-001-W5/red.log), оба теста упали. Колесо изменило масштаб с 1 до 1.1 и диаметр соседа с 72 до 79.2 px, сдвинуло центры. На Pixel 5 пять нажатий увеличили всё дерево до 1.5.
- GREEN command/probe: та же команда Playwright из frontend после npm --prefix frontend run build:stage из корня.
- GREEN observation and evidence: [green.log](../../.tasks/TASK-018-T2-FT-001-W5/green.log), оба теста прошли. При неизменных центрах и масштабе 1 размеры пары 100/200 → 120/200 → 50/120 → 50/50 %. Сосед остался 72 px до Ctrl, затем 86.39 px. Центр закреплён. То же изменение группы кнопками на Pixel 5. После Escape или «Готово» увеличение всех диаметров на 10 %.
- claim-equivalent probe changes and rationale: сценарии не изменялись. Новые контексты закрыты в finally, все запросы перехвачены, семья вымышленная.
- skipped probes or gaps (if any): физические устройства отложены владельцем.

## Commands run (with results)
- npm --prefix frontend run build:stage — успешно, [build.log](../../.tasks/TASK-018-T2-FT-001-W5/build.log).
- npm --prefix frontend run test:tree — Vitest 14/14 и Playwright 16/16, [tree.log](../../.tasks/TASK-018-T2-FT-001-W5/tree.log).
