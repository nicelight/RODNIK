---
description: "RODNIK V1. Локальная проверка и stage для Vue, Go и PostgreSQL до разработки первой функции."
status: active
last_updated: 2026-12-29
---
# Foundation Dev Path

## Gate Anchors
- Foundation Required: true
- Foundation Requirement: REQ-000
- Foundation Pseudo-Feature: FT-000
- Foundation Gate Task: TASK-005-T3-FT-000-W1

W0 проверяет локальную запись. Vue сохраняет тестовую запись через Go в PostgreSQL и читает её после перезапуска Go. В W1 владелец добавил [выкладку на stage](#foundation-stage) до [первой функции](features/FT-001-first-family-tree.md#ft-001-ac-001).

[План FT-000](tasks/plans/IMPL-FT-000.md) связывает [REQ-000](requirements.md#req-000) с задачами. Переход к продуктовым функциям открывает только статус `done` у [итоговой задачи](tasks/TASK-005-T3-FT-000-W1.task.json).

## Minimal Work Path

Все команды выполняются из корня репозитория под обычным пользователем. Нужны [Go, PostgreSQL и sqlc](../backend/README.md), Node.js 22.12+ и npm 9.5+. На Acer инструменты Go 1.25.5, sqlc 1.30.0 и npm 10.9.4 установлены в `~/.local/share/rodnik/toolchain`. В новой сессии добавьте их и утилиты PostgreSQL в PATH первой командой ниже. Node.js берётся из системы. Go, npm и Playwright используют обычные пользовательские кеши.

```sh
export PATH="$HOME/.local/share/rodnik/toolchain/bin:$(pg_config --bindir):$PATH"
npm --prefix frontend ci
./frontend/node_modules/.bin/playwright install chromium
go -C backend generate ./...
npm --prefix frontend run generate:api
```

При восстановлении окружения Acer распакуйте [Go для Linux amd64](https://go.dev/dl/) в `~/.local/share/rodnik/toolchain/go`, добавьте ссылку `bin/go` на `../go/bin/go` и положите [sqlc 1.30.0](https://github.com/sqlc-dev/sqlc/releases/tag/v1.30.0) в тот же `bin`. npm устанавливается командой `/usr/bin/npm install --global --prefix "$HOME/.local/share/rodnik/toolchain" npm@10.9.4`. На другой машине используйте свои пути к этим инструментам.

Команде `go generate` нужен доступ к настроенному Go proxy для запроса метаданных закреплённой версии `oapi-codegen`.

- Build command: `npm --prefix frontend run build` и `go -C backend build -o rodnik ./cmd/rodnik`.
- Start command: для [ручного запуска](../backend/README.md) оставить `go -C backend run ./cmd/testpostgres` открытым и передать напечатанный каталог команде `./backend/rodnik -local-test <каталог>`. При автоматической проверке запуском и очисткой управляет Playwright.
- Primary entrypoint: `backend/cmd/rodnik/` обслуживает сборку Vue и [HTTP API](contracts/http-api.md#контракт-go-и-vue).
- Smoke path: в браузере сохранить уникальное значение, перезапустить Go с той же БД, открыть страницу в новом контексте браузера и сверить значение по идентификатору записи.
- Test command: `go -C backend test -count=1 ./...` и `npm --prefix frontend run test:smoke`. Проверка Playwright сама готовит [изолированный PostgreSQL](testing/postgresql-integration.md#изоляция), применяет миграции, запускает приложение и очищает окружение.
- Evidence: для приёмки выполнить `npm --prefix frontend run test:smoke` дважды. В каждом прогоне на чистой БД должны совпасть идентификатор и значение до и после перезапуска. [Результаты приёмки](../.protocols/TASK-003-T2-FT-000-W0/verification.md).

Для разовой проверки в отдельной копии создайте свой каталог через `mktemp -d` и настройте его удаление через `trap` при выходе. Направьте временные файлы Playwright в этот каталог через `TMPDIR`, а результаты через `--output`. Если в нём запущен PostgreSQL, дождитесь его остановки перед удалением. Сохраните команду, результат и существенные замеры в протоколе, затем удалите скриншоты и сырые трассировки Playwright.

## Локальный режим

Только при явном запуске проверки Go слушает на loopback и с одного адреса отдаёт сборку Vue и [тестовые операции](contracts/http-api.md#тестовая-запись). Без этого режима ни экран, ни операции не подключаются. Проверяем доступность обоих в локальном режиме и недоступность по прямым адресам вне него.

Для запуска нужна [БД текущего прогона](testing/postgresql-integration.md#изоляция). Если принадлежность БД не подтверждена, останавливаемся до миграций и записи. Внешние сервисы не запускаем.

## Feature Pressure Map

| Feature | Pressure | Foundation Response | Probe | Status |
|---|---|---|---|---|
| [FT-001](features/FT-001-first-family-tree.md#ft-001-ac-001) | Первая связь должна сохраниться и открыться на другом устройстве | Vue и Go используют [один контракт OpenAPI](contracts/http-api.md), Go пишет и читает через [pgx и sqlc](architecture/system-architecture.md#ad-007) | Сквозная проверка выше на вымышленных данных | Путь записи и чтения проверен локально. [W1](#foundation-stage) проверяет сохранность состояния между версиями |

## Deferred Decisions

| Decision | Why deferred | Trigger to revisit |
|---|---|---|
| Подключение SMS, Telegram, S3 и OpenAI | Для проверки записи и чтения внешние сервисы не нужны | При проектировании первой функции, которой нужен соответствующий сервис |

## Foundation Exit Criteria

- Клиент и сервер собираются с типами из одного OpenAPI. Сквозная проверка проходит повторно с чистой БД без внешних сервисов.
- Тестовый экран и операции доступны только при локальной проверке. Семейные данные не используются.
- [Ручная выкладка и возврат предыдущей версии приложения](requirements.md#выкладка-stage).
- Нет нерешённых проблем уровня P0 или P1, препятствующих разработке функций. После приёмки Foundation можно переходить к FT-001.

## Foundation Stage

[W0](tasks/TASK-003-T2-FT-000-W0.task.json) принята. В W1 [запуск stage](requirements.md#запуск-stage) использует отдельный вход Vue и тот же бинарный файл Go. Команда `-migrate` применяет Goose только из каталога штатных миграций. До FT-001 достаточно таблицы версий Goose. Режим `-stage` обслуживает `frontend/dist-stage` на порту 8080 и проверяет связь с БД через `GET /readyz` (200 или 503). Подключение задают PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD, PGSSLMODE. Локальный режим W0 остаётся отдельным.

[Выкладка](requirements.md#выкладка-stage) и проверка выполняются по [инструкции](runbooks/stage-server.md). Отдельный проект Compose на sergprod, наружу ведёт существующий Caddy через web. Технический экран использует [оформление](guides/design.md#как-выбрать-оформление), без семей, входа, эскизов и S3. Они появятся с соответствующими функциями.
