# Progress — TASK-040-T3-FT-035-W1

## Attempt 1 · FT-035-AC-003

- accepted claim locator(s): .memory-bank/features/FT-035-user-settings.md#FT-035-AC-003
- RED observation and evidence: До правок реализации через обёртку из context.md выполнена команда `go -C backend test -count=1 -v ./access -run '^TestAccountPalette$'`, exit 1. Пустая БД успешно дошла до 14. GET нового аккаунта, PATCH spring и GET с тем же сеансом дали три 404 вместо 200. Неверное значение и дополнительный accountId дали 404 вместо 400, отсутствие заголовка — 404 вместо 403, GET и PATCH без сеанса — 404 вместо 401.

- GREEN observation and evidence: GET и PATCH возвращают сохранённый оттенок владельца, отказы не меняют данные. `go -C backend test -count=1 -v ./access -run '^TestAccountPalette'` прошёл (2,008 с). [Тесты](../../backend/access/account_palette_test.go) сохраняют исходные запросы RED и добавляют заполненную схему, отказы и отдельный процесс.

- Миграции с нуля до 15. Новый пользователь прочитал honey, записал и перечитал spring (200).
- Схема 14 с семьёй из двух человек → 15. Оба аккаунта получили honey. Второй выбрал leaf. Первый дважды подряд сохранял каждый вариант в последовательности spring, leaf, honey, spring. После каждой записи GET обоих совпал с PostgreSQL. Снимок остальных полей accounts, устройств и сеансов со сроками, членства, привязок, карточек, людей, дерева и связи родителя с ребёнком совпал до и после миграции и операций.
- 400 для неизвестного значения, ID в теле или query, пустого объекта, null, повтора поля и лишнего JSON. 403 без X-Rodnik или при 0. GET и PATCH дали 401 без сеанса, с имитацией ссылки интервью без сеанса, с выданной служебной cookie, на границе срока и после отзыва. Тела отказов пусты, cookie не выдавались. У обоих остались spring и leaf.
- Выход и новый вход первого с тестовым подтверждением Telegram, повторный Goose без изменений, GET в отдельном процессе на той же базе подтвердили spring и leaf. Ключ передан дочернему процессу по stdin без записи в журнал.
- Тесты используют только локальный одноразовый PostgreSQL, testpostgres.Open проверяет data_directory, WithCluster останавливает и удаляет кластер. Права на внешние системы не использованы.

## Изменения и проверки

В backend изменены migrations/00015_account_palette.sql, access/account_palette.go, access/account_palette_http.go, access/account_palette.sql, access/account_palette.sql.go, access/account_palette_test.go, access/access_http.gen.go, rodnik.openapi.yaml. Дополнительно зарегистрирован запрос в sqlc.yaml и распространена проверка X-Rodnik на PATCH в access/telegram_http.go. Генерация не изменила models.go. Клиент получил frontend/src/record-api.d.ts. Владельца определяет запрос «Доступа» по действующему сеансу сайта, при записи блокирует строку сеанса FOR SHARE. Сторонних записей, новых межмодульных вызовов или изменений прав нет. Hard scopes не заданы.

Команды из корня через обёртку context.md. Первые попытки генерации остановились из-за отсутствия GOPATH и GOPROXY=off. Повтор с локальным файловым кэшем прошёл без сети.

- `sh -c 'GOPATH="$GOMODCACHE/../go-path" GOPROXY=file://$GOMODCACHE/cache/download go -C backend generate ./...'` — успешно.
- `npm --prefix frontend run generate:api` и `npm --prefix frontend run build:stage` — успешно, только локальная сборка.
- `git diff --check backend frontend/src/record-api.d.ts` — без ошибок.
- `go -C backend test -count=1 ./...` — exit 0. Прошли родительский пакет с проверками границ, access (10,319 с), cmd/rodnik (18,373 с), internal/testpostgres, tree и tree/kinship. В cmd/testpostgres и internal/localcheck нет тестов.
