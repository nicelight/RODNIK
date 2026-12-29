# Verification — TASK-010-T3-FT-001-W4

## What was verified
Попытка 1. [Карточка](../../.memory-bank/tasks/TASK-010-T3-FT-001-W4.task.json) единственная в индексе, T3 W4 in_progress. TASK-008 закрыта, план и Backbone на ревизии 2. [FT-001-AC-014](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-014) охватывает создание по имени или одной связи и повторное чтение трёх поколений. [Передача исполнителя](handoff.md).

## Verification basis
- REQ-001, REQ-003, REQ-025 в пределах AC-014. PRD «Неполные сведения», domains/family-tree.md, domains/account-access.md «Участие в дереве», invariants.md «Сохранность истории». Одноимённые люди различаются по ID, связанные карточка и ребро записываются атомарно.
- AD-001/007/010, «Граф родства», boundary-map.md «Modules», «Dependency Graph» и [Дерево → Доступ](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие). Сгенерированный маршрут передаёт данные в Service.AddRelative. Только Дерево пишет people, cards, parent_links. В той же транзакции публичный ForAddRelative проверяет сеанс, членство и привязку, OwnerCard проверяет второй конец в разрешённом дереве. HTTP и cmd не записывают родство. Запросы sqlc используют pgx.
- http-api.md «Контракт Go и Vue», «Передача сеанса», «Семейное дерево», frontend-architecture.md «Стек» и «Организация кода», design.md «Как выбрать оформление» и «Дерево жизни». В FamilyTree.vue тип из общей OpenAPI, same-origin Fetch с X-Rodnik и cookie сайта, i18next и Intl.Segmenter, настройки из rodnik-preferences.json. Расчёт поколений отдельной ветви остаётся на клиенте.

## Executor claim path
По [progress.md](progress.md), [RED](../../.tasks/TASK-010-T3-FT-001-W4/red.log) — POST имени получил 404 и второе чтение вернуло только основателя. [GREEN](../../.tasks/TASK-010-T3-FT-001-W4/green.log) — тот же TestAddRelativeFT001AC014 подтвердил сохранение, оба направления связи, чтение и откат при ошибке INSERT. Дополнена проверка связи в ответе. Путь соответствует AC-014.

## Task-scoped checklist
- [x] REQ-001/003. В Chromium через локальный HTTPS httptest на 127.0.0.1 с динамическим портом, подменой Telegram и блокировкой сторонних запросов создана отдельная карточка Саида. Добавлены безымянный родитель и Лола с вариантами Лоло и Lola. Через среднюю карточку прошли в обе стороны. [360×740](../../.tasks/TASK-010-T3-FT-001-W4/verify-phone.png) и после перезапуска Go в новом контексте [1440×900](../../.tasks/TASK-010-T3-FT-001-W4/verify-desktop.png) показывают подпись «Родитель», два ребра, детей выше родителей. GET вернул те же четыре карточки с теми же ID.
- [x] REQ-003/025. Обратное направление создания и защита данных проверены отдельной пробой ниже. Исходная карточка и привязки сохранены. Штатный тест через реальные маршруты дополнительно проверил ошибку INSERT.
- [x] Изоляция по testing/postgresql-integration.md. Только вымышленные данные, новая БД на прогон, initdb peer/reject, без TCP, сверка data_directory на каждом подключении. WithCluster останавливает свой экземпляр и убирает каталог в defer. Удаление подтверждено в Playwright и Go. Goose 1–4 с нуля и повтор на заполненной базе. Схема БД в задаче не изменялась.

## Regression / non-goals
- [x] Существующий маршрут первого родителя сохранился. Поиск, правка и соединение готовых карточек не входят в результат. Изменения доступа, формы, локализации, размещения отдельной ветви и регистрации теста необходимы для этой же операции. Ограничений путей нет, запрещённые действия исключены. Физические устройства отложены владельцем, выкладки не было.

## Reused execute evidence
Результаты исполнителя не засчитывались вместо запуска.

## Repeated checks
Все четыре обязательные команды и Playwright заново прошли в одноразовой копии текущих backend, frontend и docs/design с установленными node_modules, чтобы генераторы не меняли исходники. [Лог и два снимка GET](../../.tasks/TASK-010-T3-FT-001-W4/verify-gates.log). После генерации diff backend и cmp record-api.d.ts подтвердили совпадение.

```sh
source /tmp/rodnik-tools.AuyyRwy2/env
go -C backend generate ./...
npm --prefix frontend run generate:api
go -C backend test -count=1 ./...
npm --prefix frontend run build:stage
(cd frontend && node_modules/.bin/playwright test add-relative.spec.ts --reporter=list)
```

## New targeted probes
[Независимая проба Go](../../.tasks/TASK-010-T3-FT-001-W4/verify_relative_test.go) и [результат со снимком БД](../../.tasks/TASK-010-T3-FT-001-W4/verify-relative.log). На сгенерированных маршрутах созданы две семьи с одноимёнными владельцами и отдельный тёзка. Через parentId добавлены его безымянный ребёнок и следующее поколение Ёдгор с вариантами Ёдгорҷон и Yodgor. После повторного Goose и GET вторым сеансом совпали обе связи через один ID. На новом подключении pgx/sqlc в первой семье четыре карточки и две связи, всего пять человек. После каждого отказа целиком сверены люди, карточки, связи, членство и привязки обеих семей. Пустое имя без связи дало 400, чужие ID с обеих сторон, отсутствие X-Rodnik или привязки — 403, отсутствие сеанса и выход — 401. Отложенный триггер на связь прервал COMMIT с 503. Во всех случаях тела ответов пустые и снимки до и после соответствующего запроса идентичны.

```sh
out="$PWD/.tasks/TASK-010-T3-FT-001-W4"
overlay=$(mktemp)
printf '{"Replace":{"%s/backend/cmd/rodnik/verify_relative_test.go":"%s/verify_relative_test.go"}}\n' "$PWD" "$out" > "$overlay"
go -C backend test -overlay="$overlay" -count=1 -v -run '^TestVerifyRelative010$' ./cmd/rodnik
```

## История попытки 1
Функциональная проверка прошла. Затем [семантическая проверка](red-verification.md) обнаружила запись из старой формы в чужую семью. Для решения о закрытии нужен результат после исправления.

## Попытка 2
Подтверждены прежние границы FT-001-AC-014, REQ-001/003/025, ревизия 2, T3, зависимость TASK-008 done и [передача](handoff.md#попытка-2). Задача in_progress. В [OpenAPI](../../backend/rodnik.openapi.yaml#L340), типах Go и Vue и [форме](../../frontend/src/tree/FamilyTree.vue#L85) теперь обязателен treeId. [Дерево](../../backend/tree/add_relative.go) в транзакции сопоставляет его с результатом ForAddRelative по [контракту Дерево → Доступ](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие) до записи. Проверка родственника в пределах дерева сохранена. Новый владелец данных, миграции и обход публичной операции отсутствуют. /parents сохраняет отдельную проверку собственного ID.

### Executor claim path
[Исходный RED](../../.tasks/TASK-010-T3-FT-001-W4/red.log) сохранился. [Повтор проблемы](../../.tasks/TASK-010-T3-FT-001-W4/retry/red.log) до исправления дал 200 и чужую запись. [После исправления](../../.tasks/TASK-010-T3-FT-001-W4/retry/tabs.log) тот же сценарий даёт 403 без записи. [Go GREEN](../../.tasks/TASK-010-T3-FT-001-W4/retry/green.log) повторяет успех и отказы с treeId, обе семьи проверены. [Команды, gates и smoke](progress.md#попытка-2).

### Reused execute evidence
Результаты исполнителя и предыдущей попытки оставлены для истории. Все выводы проверены заново.

### Repeated checks
В одноразовой копии backend, frontend с установленными зависимостями и docs/design повторены [четыре команды и Playwright](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-gates.log) из раздела первой попытки. При GOPROXY=off Go не читал метаданные генератора. С локальным `export GOPROXY="file://$(go env GOMODCACHE)/cache/download" npm_config_offline=true` все команды прошли, сгенерированные исходники совпали (diff и cmp). Штатный тест подтвердил откат при ошибке INSERT. В Chromium через локальный HTTPS добавлены Саид, безымянный родитель и Лола с двумя вариантами имени. После перезапуска Go сохранились те же ID и обе связи через человека 34dff7d4… На [360×740](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-phone.png) и [1440×900](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-desktop.png) видны три поколения и подпись «Родитель», доступны переходы в обе стороны.

### New targeted probes
- [Проба Go](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify_relative_test.go) и [снимок pgx/sqlc](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-relative.log). Команда первой попытки с `out="$PWD/.tasks/TASK-010-T3-FT-001-W4/retry"`. После повторного Goose сохранились тёзки с разными ID и цепочка через безымянного ребёнка. Для каждого из 14 отказов сверены пустой ответ и все строки people, cards, parent_links, tree_bindings и tree_memberships двух семей. Проверены смена аккаунта с отдельной карточкой и обоими направлениями связи, чужие ID, пустой и повторный treeId, пустое имя без связи, отсутствие заголовка, сеанса или привязки, выход и сбой COMMIT. Изменений нет.
- [Playwright с двумя вкладками](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-tabs.cjs), [локальная подмена двух тестовых личностей](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-fixture.patch), [лог](../../.tasks/TASK-010-T3-FT-001-W4/retry/verify-tabs.log). Chromium 151, 1280×720, https://127.0.0.1 с динамическим портом. При смене Зуҳро на Лолу старая вкладка продолжает показывать прежнюю форму, но POST с прежним treeId получает пустой 403 и сообщение «Нет доступа к дереву». GET по чужому ID также даёт пустой 403. После перезагрузки Лола видит только себя. Снимок людей, карточек и связей обеих семей совпал до и после отказа. Свежая форма добавила Дилбар только в дерево Лолы. В первом запуске Chromium не предоставил пустое тело через response.text(), проверку заменил на Content-Length 0 и повторил в новых БД. Go независимо проверяет длину тела.
- Каждый прогон локальный, с вымышленными данными, подменой Telegram, блокировкой внешних запросов и отдельным PostgreSQL по правилам первой попытки. Каталоги кластеров удалены, включая неудачный запуск пробы. Физические устройства отложены, выкладки не было.

Повтор двух вкладок после build:stage в одноразовой копии. Указать абсолютный путь к каталогу retry в out.

```sh
d=$(mktemp -d)
patch -o "$d/fixture.go" backend/access/telegram_sign_in_test.go < "$out/verify-fixture.patch"
printf '{"Replace":{"%s/backend/access/telegram_sign_in_test.go":"%s/fixture.go"}}\n' "$PWD" "$d" > "$d/access-overlay.json"
go -C backend test -overlay="$d/access-overlay.json" -c -o "$d/test" ./access
cd frontend
node_modules/.bin/tsc browser-site.ts --skipLibCheck --target es2022 --module commonjs --outDir "$d"
mv "$d/browser-site.js" "$d/run.cjs"
RED_TEMP="$d" NODE_PATH=$PWD/node_modules node "$out/verify-tabs.cjs"
```

## Verdict
VERDICT: PASS

## Handoff
Статус не менялся. Следующий шаг для /autopilot — повторный независимый /red-verify TASK-010-T3-FT-001-W4 перед закрытием T3.
