# Ход выполнения TASK-010-T3-FT-001-W4

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- skipped probes or gaps (if any): физических устройств по решению владельца не использовали.
- accepted claim locator(s): FT-001-AC-014
- RED command/probe: `go -C backend test -count=1 -v -run TestAddRelativeFT001AC014 ./cmd/rodnik`
- RED observation and evidence: после in_progress до правок продукта POST /api/tree/cards только с именем Саид получил 404, GET второго сеанса вернул одну Асию, связей нет. [red.log](../../.tasks/TASK-010-T3-FT-001-W4/red.log).
- GREEN command/probe: тот же Go-тест и `npm --prefix frontend run test:smoke`.
- GREEN observation and evidence: [green.log](../../.tasks/TASK-010-T3-FT-001-W4/green.log) — Лола с двумя вариантами → безымянная карточка → Саид, отдельно Асия → ребёнок без имени. Пустой ввод без связи 400, чужой ID с каждой стороны 403 без данных, потеря сеанса 401, ошибка триггера на INSERT связи 503. После отказов в БД 6 человек, из них 5 в основном дереве с 3 связями, обе семьи без изменений по GET. Контроль через новое подключение pgx и sqlc.
- claim-equivalent probe changes and rationale: усилили проверку присутствия связи в ответе POST, сохранили исходную проверку создания по имени и чтения другим сеансом. При первой сборке исправили тип входа на сгенерированный AddRelativeJSONRequestBody.
- T3 isolation/cleanup/permission evidence: WithCluster создаёт на каждый прогон отдельный PostgreSQL с локальным сокетом и peer, без TCP. Open проверяет data_directory при подключении. pg_ctl fast stop и очистка в defer, Playwright проверяет удаление каталога. Telegram подменён, вымышленные данные, forbidden_scope не затронут. Нет write_boundary. Goose 1–4 с нуля, миграций не добавляли.

## Изменения
- backend/tree/add_parent.go, add_relative.go, add_parent.sql, add_parent.sql.go, tree_http.go, tree_http.gen.go, backend/rodnik.openapi.yaml и frontend/src/record-api.d.ts. Сохранён API первого родителя, новая POST /api/tree/cards создаёт отдельную карточку или принимает один ID существующего родителя или ребёнка. AD-001/007/010. Запись человека, карточки и связи в транзакции Дерева, с проверкой ID внутри разрешённого дерева. Использованы уже подключённые запросы и маршруты.
- backend/access/tree_membership.go — публичная проверка действия ForAddRelative по ребру Дерево → Доступ. Проверяется сеанс, членство и привязка. Для первого родителя ребёнком может быть только сам участник при вызове /parents. Других потребителей ForAddParent не было.
- backend/cmd/rodnik/add_relative_test.go — тест на реальных сгенерированных маршрутах и двух семьях.
- frontend/src/tree/FamilyTree.vue — расширена существующая форма, frontend/src/tree/familyLayout.ts — учёт поколений у отдельной ветви, frontend/src/stage.ts — перевод. frontend/add-relative.spec.ts и frontend/package.json — сценарий и регистрация smoke. Дополнения к touched_files нужны для того же результата.
- Статус в карточке, протокол и доказательства текущей задачи.

## Проверки
Из корня, `source /tmp/rodnik-tools.AuyyRwy2/env`. Успешно прошли `go -C backend generate ./...`, `npm --prefix frontend run generate:api`, `go -C backend test -count=1 ./...`, `npm --prefix frontend run build:stage` ([gates.log](../../.tasks/TASK-010-T3-FT-001-W4/gates.log)), `git diff --check`.
- `npm --prefix frontend run test:smoke` — 8/8. В [browser.log](../../.tasks/TASK-010-T3-FT-001-W4/browser.log) одинаковые ID четырёх карточек и две связи через безымянную карточку на [360×740](../../.tasks/TASK-010-T3-FT-001-W4/phone.png) и после перезапуска Go в новом контексте [1440×900](../../.tasks/TASK-010-T3-FT-001-W4/desktop.png). В каждом направлении выбраны все три поколения.
- `npm --prefix frontend run test:tree` — Vitest 3/3 и Playwright 3/3 ([tree.log](../../.tasks/TASK-010-T3-FT-001-W4/tree.log)).

## Попытка 2
### Claim-linked RED / GREEN (T2/T3)
- attempt: 2
- applicability: applicable
- skipped probes or gaps (if any): физические устройства отложены.
- accepted claim locator(s): FT-001-AC-014
- correction basis: [семантическая проверка попытки 1](red-verification.md), старые результаты supporting-only. Сохранён исходный RED попытки 1.
- RED command/probe: из frontend, `RED_TEMP=/tmp/rodnik-red010-c45Ha5 NODE_PATH=$PWD/node_modules node /tmp/rodnik-red010-c45Ha5/check.cjs` на исходном тестовом адаптере проверяющего.
- RED observation and evidence: [две вкладки до исправления](../../.tasks/TASK-010-T3-FT-001-W4/retry/red.log). После смены аккаунта старая форма Зуҳро получила 200, Саид и вариант Саидҷон сохранились в дереве Лолы.
- GREEN command/probe: из корня с тем же env, `tmp=$(mktemp -d)`, `go -C backend test -overlay /tmp/rodnik-red010-c45Ha5/overlay.json -c -o "$tmp/test" ./access`, в frontend `RED_TEMP="$tmp" NODE_PATH=$PWD/node_modules node /tmp/rodnik-red010-c45Ha5/check.cjs`. Отдельно `go -C backend test -count=1 -v -run TestAddRelativeFT001AC014 ./cmd/rodnik`, четыре gates карточки, `npm --prefix frontend run test:smoke` и `git diff --check`.
- GREEN observation and evidence: [две вкладки](../../.tasks/TASK-010-T3-FT-001-W4/retry/tabs.log). Дерево формы c670e9fc… отлично от разрешённого 0bac5ca3…, POST получает 403. psql и pgx видят только Зуҳро и Лолу, без вариантов. [Go](../../.tasks/TASK-010-T3-FT-001-W4/retry/green.log) проверяет обе семьи после 403, обязательность treeId, успех именованной карточки и обоих направлений, варианты, отказы и откат. [Gates](../../.tasks/TASK-010-T3-FT-001-W4/retry/gates.log) прошли, [smoke](../../.tasks/TASK-010-T3-FT-001-W4/retry/browser.log) 8/8, diff чист.
- claim-equivalent probe changes and rationale: в тестах POST обязателен ID открытого дерева, добавлен запрос из другого сеанса с уже созданным собственным деревом. Сценарий двух вкладок проверяющего без изменений.
- T3 isolation/cleanup/permission evidence: новые кластеры WithCluster/Open, изоляция как в попытке 1, подменённый Telegram, removed true в двух прогонах. Без внешних служб, миграций и выкладки, запреты соблюдены.

Изменены backend/rodnik.openapi.yaml, backend/tree/tree_http.gen.go, frontend/src/record-api.d.ts, frontend/src/tree/FamilyTree.vue (единственный продуктовый клиент POST /api/tree/cards), backend/tree/tree_http.go, backend/tree/add_relative.go, backend/cmd/rodnik/add_relative_test.go и протокол. В транзакции Дерева ID из формы должен совпасть с результатом Доступа до создания человека. Контракт /parents с проверкой собственного ID не менялся.
