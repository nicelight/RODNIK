# Plan — TASK-012-T2-FT-001-W4

## Preflight-confirmed change surface
Масштаб дерева и диаметр одного подвижного портрета. Не включаем групповое выделение и перенос. В frontend нужны src/tree/{FamilyTree.vue,treeZoom.ts,treeZoom.test.ts,visibleFamily.ts} для экрана, расчётов и границ, tree-zoom.spec.ts для поведения, package.json для test:tree и src/stage.ts для перевода. write_boundary не задана, запретов нет. Без изменения API и раскладки.

## Claim-linked RED / GREEN (T2/T3)
- expected applicability: applicable
- accepted claim locator(s): FT-001-AC-005 (REQ-039)
- planned test/probe and environment: npm --prefix frontend run build:stage, Playwright Chromium с локальными ответами, Vitest. Снять Performance в мобильном профиле.
- observable RED: при Ctrl у подвижного человека диаметр не меняется.
- corresponding GREEN: 40 и 160 при соседе 80, после отдаления отношение 2, обе половины пары защищены. Кнопки меняют масштаб на телефоне.
- Owner: scheduler

## Попытка 2
Область исправления — FamilyTree.vue и tree-zoom.spec.ts. По AC-005 и разделу о производительности зафиксировать порядок чтений, проверить соответствие слоёв и повторить замер кадров.
