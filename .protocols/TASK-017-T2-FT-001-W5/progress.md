# Progress — TASK-017-T2-FT-001-W5
## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-007 (REQ-039)
- RED command/probe: npm --prefix frontend run build:stage, затем из frontend node_modules/.bin/playwright test portrait-return.spec.ts --reporter=list
- RED observation and evidence: .tasks/TASK-017-T2-FT-001-W5/red.log, оба сценария провалены. После А (650) → Б (1030) Вера осталась в x=880 до 2032 мс при x соседа 790 и радиусах 36 и 72. В 0 мс размер соседа ещё не применён.
- GREEN command/probe: npm --prefix frontend run build:stage и npm --prefix frontend run test:tree
- GREEN observation and evidence: .tasks/TASK-017-T2-FT-001-W5/build.log и .tasks/TASK-017-T2-FT-001-W5/green.log. Покадровые массивы [мс, x, y, x соседа, y соседа, x конца линии, y конца линии] с шагом 16 мс. Первый свободный перенос сохраняется при наложении супругов в центре. При отпускании x=880, сосед x=790, диаметры 72 и 144. Отклонения от Б по x в 432/944/1440 мс +16.71875, −5.8125, +2.046875 px. В 1984 мс x=1029.953125, в 2000–2032 мс x=1030. Линия следует за портретом, сосед неподвижен. При reduced motion сразу Б.
- claim-equivalent probe changes and rationale: формат вывода уплотнён, дополнительно проверен последний кадр до остановки, те же входы и проверки. Промежуточный прогон из frontend node_modules/.bin/playwright test portrait-return.spec.ts portrait-drag.spec.ts --reporter=list — 4 прошли (.tasks/TASK-017-T2-FT-001-W5/test.log).
- skipped probes or gaps (if any): физические устройства отложены. Внешние запросы заблокированы, каждый сценарий в отдельном закрываемом контексте, без БД.

## Изменения
frontend/src/tree/FamilyTree.vue применяет последний ввод и запускает возврат через movePortrait, меняя только движущийся узел и его линии, без пересчёта раскладки в кадрах. frontend/src/tree/portraitReturn.ts содержит расчёты. frontend/portrait-return.spec.ts проверяет браузер. Дополнительно frontend/src/tree/portraitReturn.test.ts для Vitest и frontend/package.json для включения в test:tree. AD-002 соблюдено, состояние принадлежит экрану, сервер и контракты без изменений. Жёстких ограничений путей нет, запрещённая область не затронута. Сопоставление карточки и актуальных ссылок расхождений не выявило. git diff --check -- frontend/src/tree/FamilyTree.vue frontend/package.json без замечаний.
