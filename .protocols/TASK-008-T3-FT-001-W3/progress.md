# Ход выполнения TASK-008-T3-FT-001-W3

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- skipped probes or gaps (if any): нет
- accepted claim locator(s): FT-001-AC-001
- RED command/probe: `go -C backend test -count=1 -v -run TestAddParentFT001AC001 ./cmd/rodnik`
- RED observation and evidence: после in_progress до изменения продукта POST /api/tree/parents вернул 404, GET со второго устройства показал пустой список связей. [red.log](../../.tasks/TASK-008-T3-FT-001-W3/red.log).
- GREEN command/probe: `go -C backend test -count=1 -v -run TestAddParentFT001AC001 ./cmd/rodnik`, `npm --prefix frontend run test:smoke`.
- GREEN observation and evidence: [green.log](../../.tasks/TASK-008-T3-FT-001-W3/green.log) — подмена ребёнка и отсутствие членства дают 403, выход 401, неверная форма 400, прерывание триггером перед INSERT связи 503. До и после отказа и отката в двух семьях суммарно 2 человека, 2 карточки и 0 связей, после успеха 3, 3 и 1. Сверены обе семьи, ID и ревизии. [browser.log](../../.tasks/TASK-008-T3-FT-001-W3/browser.log) — от открытия до первой связи 755 мс в автоматическом сценарии с тестовым Telegram, без порога и без оценки скорости человека. На телефоне 360×740 и после перезапуска Go и входа на компьютере 1440×900 одинаковые карточки и связь Лола e5c99073-3ab7-4e70-a38b-0b41f7a7fb0a → Зуҳро 3b854606-b3af-4860-a52f-aa7b47f2b093. На обоих подмена ребёнка даёт пустой 403, сверено новое подключение pgx после каждого устройства.
- claim-equivalent probe changes and rationale: исходный POST и GET дополнены отказами, проверкой sqlc и принудительным откатом. Playwright проверяет от регистрации до отображения, отдельный и общий прогоны.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open, на прогон временный закрытый сокет, проверка data_directory, остановка и очистка, проверка удаления из Playwright. Только вымышленные данные, внешняя сеть заменена. Forbidden scope не затронут. Схема БД не менялась, использована миграция 00002, с нуля Goose применил 1–4.

## Проверки
Из корня с `source /tmp/rodnik-tools.AuyyRwy2/env` прошли четыре команды карточки в указанном порядке [gates.log](../../.tasks/TASK-008-T3-FT-001-W3/gates.log). Отдельно прошёл в frontend `./node_modules/.bin/playwright test first-parent.spec.ts --reporter=list` после build:stage [browser-initial.log](../../.tasks/TASK-008-T3-FT-001-W3/browser-initial.log). Первый общий smoke дал 5/6 из-за route.continue в старом start-tree.spec.ts [журнал](../../.tasks/TASK-008-T3-FT-001-W3/browser-first-smoke.log). После уменьшения максимального диаметра и длины линии для видимости кнопки выхода на компьютере прошли `go -C backend build -o rodnik ./cmd/rodnik`, `npm --prefix frontend run build`, повтор `npm --prefix frontend run build:stage` [builds.log](../../.tasks/TASK-008-T3-FT-001-W3/builds.log) и полный smoke 6/6, без изменения старого теста. `git diff --check` чисто. [Ввод](../../.tasks/TASK-008-T3-FT-001-W3/add.png), [телефон](../../.tasks/TASK-008-T3-FT-001-W3/phone.png), [компьютер](../../.tasks/TASK-008-T3-FT-001-W3/desktop.png).

## Изменения
Без ограничения путей. AD-001/006/007/010. Дерево ведёт транзакцию. Дерево → Доступ через ForAddParent проверяет сеанс, членство и привязку именно к ребёнку. Новые человек, карточка и связь пишутся в разрешённом дереве. На HTTP только разбор и передача. Существующая регистрация подключает сгенерированный маршрут. Форма переиспользована в FamilyTree.vue без отдельного компонента. Интеграционный тест в cmd/rodnik для проверки реальных маршрутов. Дополнительно к подсказкам нужны публичная проверка действия, SQL и генерация, расширение тестовой сверки БД, перевод и регистрация smoke.

- backend/access/tree_membership.go, backend/access/telegram_sign_in_test.go
- backend/tree/add_parent.go, backend/tree/add_parent.sql, backend/tree/add_parent.sql.go, backend/tree/start_tree.go, backend/tree/tree_http.go, backend/tree/tree_http.gen.go
- backend/cmd/rodnik/add_parent_test.go, backend/rodnik.openapi.yaml, backend/sqlc.yaml
- frontend/src/tree/FamilyTree.vue, frontend/src/stage.ts, frontend/src/record-api.d.ts, frontend/first-parent.spec.ts, frontend/package.json
- Статус карточки и локальные протокол и доказательства этой задачи.
