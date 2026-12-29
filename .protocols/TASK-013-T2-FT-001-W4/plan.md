# Plan — TASK-013-T2-FT-001-W4

## Claim-linked RED / GREEN
- accepted claim locator(s): FT-001-AC-006 / REQ-039
- Мышь и касание в отдельных контекстах Playwright. До изменений перенос матери не меняет координаты, после него координаты центра шарика и конца линии соответствуют отпусканию. Проверить закрепление пары и подвижность супругов при двух браках.

## Scope
FamilyTree.vue, portraitDrag.ts, portrait-drag.spec.ts и дополнительно portraitDrag.test.ts для Vitest и package.json для включения в test:tree. Состояние экрана, без записи на сервер. Без групп и возврата при пересечении. write_boundary и forbidden_scope не заданы. Сборка npm --prefix frontend run build:stage, затем test:tree. Закрытие у scheduler.

## Повтор 1/2
Проверить границы проекции после переноса и при масштабе 160%, ограничить обновления неподвижных портретов и линий. Регрессия по .tasks/TASK-013-T2-FT-001-W4/verify-drag.cjs, сборка, test:tree.
