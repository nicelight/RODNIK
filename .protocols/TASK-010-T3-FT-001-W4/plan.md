# Plan — TASK-010-T3-FT-001-W4
Сохранить человека по имени или связи. Существующий API первого родителя сохранить. Поиск, правка и связь двух готовых карточек вне задачи.
## Preflight-confirmed change surface
backend/tree, backend/access/tree_membership.go (проверка действия), backend/cmd/rodnik (тест маршрута), OpenAPI и генерация Go/Fetch/sqlc. В миграции 00002 уже есть variants и две внешние ссылки. frontend/src/tree, stage.ts и Playwright с регистрацией в package.json.
## Claim-linked RED / GREEN (T2/T3)
- expected applicability: applicable
- accepted claim locator(s): FT-001-AC-014
- planned test/probe and environment: POST /api/tree/cards, чтение GET, sqlc, Playwright, 4 gates карточки.
- observable RED: нельзя создать отдельного человека.
- corresponding GREEN: отдельная карточка и две связи через безымянную карточку после чтения, отказы и откат без записи.
- T3 isolation, safe rerun, cleanup, and permission boundary: WithCluster/Open проверены, отдельный локальный сокет и очистка, тестовый Telegram. write_boundary не задан, forbidden_scope исключён.

## Попытка 2
Разрешённый повтор по red-verification.md. Передать treeId с экрана и сверить с выданным Доступом деревом в транзакции. Форма другого дерева должна получить 403 без записи. Сверить обе семьи через Go и повторить две вкладки проверяющего. Старые результаты — supporting-only.
