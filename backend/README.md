# Локальная проверка Go и PostgreSQL

Из корня репозитория под обычным пользователем. Нужны Go 1.24+, PostgreSQL с серверными утилитами `initdb` и `pg_ctl` в PATH, для генерации — sqlc 1.30.0.

```sh
export PATH="$(pg_config --bindir):$PATH"
go -C backend generate ./...
go -C backend build -o rodnik ./cmd/rodnik
go -C backend test -count=1 ./...
```

Генерация обновляет типы и маршруты Go по [OpenAPI](rodnik.openapi.yaml), а также запросы sqlc по [конфигурации](sqlc.yaml). Тесты используют только временные кластеры.

Для проверки вручную запустите `go -C backend run ./cmd/testpostgres`. После миграции Goose он напечатает путь к каталогу. Оставьте терминал открытым. В другом терминале из корня запустите `./backend/rodnik -local-test <путь>`. Сервер напечатает адрес на loopback и будет отдавать API и файлы из `frontend/dist/`, если клиент собран.

Перезапускайте сервер с тем же путём. После завершения остановите сервер и отправьте EOF (Ctrl+D) в первом терминале. Дождитесь выхода утилиты, которая остановит PostgreSQL и удалит свой каталог.

## Stage

Для [постоянной БД стенда](../.memory-bank/runbooks/stage-server.md) нужны
`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` и `PGSSLMODE`.
Из корня проекта `./backend/rodnik -migrate` применяет [миграции Goose](migrations/README.md)
и завершает работу. Затем `./backend/rodnik -stage` отдаёт сборку `frontend/dist-stage`
на порту 8080. Проверка `GET /readyz` возвращает 200 при связи с БД и 503 при сбое.
Каждый режим запускают отдельно.

## Вход на сайте

Передайте процессу Go числовой `TELEGRAM_CLIENT_ID` своего окружения из локального
`.env` вне Git. На stage Compose получает его из файла окружения сервера.
Пустое значение оставляет вход недоступным. В [Telegram Login](https://core.telegram.org/bots/telegram-login)
для этого приложения требуется разрешённый HTTPS origin сайта и стандартная
подпись RS256. Публичный Client ID браузер получает при начале попытки,
секрет клиента для этого способа входа не используется.

Для проверок после сборки Go выполните из корня `npm --prefix frontend run build`,
`npm --prefix frontend run build:stage` и `npm --prefix frontend run test:smoke`.
Тестовый сервер для входа компилируется только в тестах. Playwright подменяет
библиотеку Telegram, сервер проверяет подпись локальным ключом.
