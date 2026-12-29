# Progress — TASK-014-T2-FT-001-W4

## Current status
- state: verifying
- last update: 2026-12-29T19:07:56+05:00

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-009 (REQ-039, REQ-041)
- RED command/probe: (cd frontend && ./node_modules/.bin/playwright test tree-selection.spec.ts --reporter=list --output=../.tasks/TASK-014-T2-FT-001-W4/red)
- RED observation and evidence: [лог](../../.tasks/TASK-014-T2-FT-001-W4/red.log), [снимки](../../.tasks/TASK-014-T2-FT-001-W4/red). Все три сценария упали. Рамка дала пустые наборы вместо троих и двоих, на Pixel 5 не было «Выбрать».
- GREEN command/probe: npm --prefix frontend run build:stage && (cd frontend && ./node_modules/.bin/playwright test tree-selection.spec.ts --reporter=list --output=../.tasks/TASK-014-T2-FT-001-W4/green), затем npm --prefix frontend run test:tree
- GREEN observation and evidence: [сборка](../../.tasks/TASK-014-T2-FT-001-W4/build.log), [ID](../../.tasks/TASK-014-T2-FT-001-W4/green.log), [снимки](../../.tasks/TASK-014-T2-FT-001-W4/green), [10 Vitest и 12 Playwright](../../.tasks/TASK-014-T2-FT-001-W4/tree.log) прошли. Рамка выделила Аню, Бориса, Яну, пропустив край Олега и пару Али/Лола. Ctrl по паре ничего не изменил, по Борису оставил Аню и Яну. Фон снял обводки, Ctrl добавил Бориса, Esc снял. При двух браках выбраны Вера и Лола. В Pixel 5 И11 и И12 после ухода за край и возврата сохранили обводки, касание убрало И11, «Готово» очистило группу. Выбор для карточки и диалоги не открылись, вызовов поиска или сравнения нет.
- claim-equivalent probe changes and rationale: одинаковые сценарии, отдельные папки артефактов.
- skipped probes or gaps (if any): физические устройства отложены по плану, браузер Chromium. Новые контексты закрыты в finally, данные вымышленные, запросы перехвачены, БД не нужна.

## Изменения
В frontend/src/tree/ FamilyTree.vue хранит группу по ID отдельно от карточки, обрабатывает жесты и показывает рамку, portraitSelection.ts проверяет центры. frontend/tree-selection.spec.ts проверяет интерфейс. Дополнительно frontend/src/tree/portraitSelection.test.ts для расчётов, frontend/src/stage.ts для русских подписей, frontend/package.json для test:tree. Ограничений по путям нет. API и семейные данные не менялись. Изменение размеров и перенос группы относятся к следующим задачам.
