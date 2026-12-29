# Handoff — TASK-012-T2-FT-001-W4

Попытка 1, in_progress, исполнитель завершил изменения. В frontend/src/tree/FamilyTree.vue экран хранит относительные диаметры и общий масштаб отдельно, объединяет события за кадр и масштабирует слой людей и SVG-группу. В treeZoom.ts и treeZoom.test.ts расчёты и пределы. Дополнительно visibleFamily.ts оставляет место для увеличения на краях, src/stage.ts переводит кнопки, package.json включает tree-zoom.spec.ts в test:tree. Общие пределы 65–160% и шаг кнопки 10 п.п. по эскизу tree-study.js. Ограничений write_boundary нет.

[FT-001-AC-005, RED и GREEN, замеры](progress.md). Для повтора с окружением /tmp/rodnik-tools.AuyyRwy2/env выполнить npm --prefix frontend run build:stage и npm --prefix frontend run test:tree. Перехват запросов, новые контексты, вымышленная семья. Физические проверки отложены. Кандидатов на переиспользование нет. Изменений спецификаций и навигации не требуется.

Следующий шаг — /verify TASK-012-T2-FT-001-W4, закрытие у планировщика.

## Попытка 2
После FAIL по порядку чтений в FamilyTree.vue рассчитываем видимое окно до записи scale. Смещение применяет ResizeObserver после штатного layout. В tree-zoom.spec.ts добавлена проверка порядка чтений. [Повтор RED, GREEN и Performance](progress.md#попытка-2--claim-linked-red--green-t2t3). Прежние доказательства сохранены как история, повторное использование квитанций не предлагалось. Границы, команды и пропуски прежние. Статус in_progress. Следующий шаг — /verify TASK-012-T2-FT-001-W4 по попытке 2.
