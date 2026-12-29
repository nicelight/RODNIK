---
description: "RODNIK V1. Локальная проверка Vue, Go и PostgreSQL до разработки первой функции."
status: active
last_updated: 2026-12-29
---
# Foundation Dev Path

## Gate Anchors
- Foundation Required: true
- Foundation Requirement: REQ-000
- Foundation Pseudo-Feature: FT-000
- Foundation Gate Task: pending_foundation_to_tasks

Владелец утвердил одну сквозную проверку до [первой функции](features/FT-001-first-family-tree.md#ft-001-ac-001). Vue сохраняет тестовую запись через Go в PostgreSQL и читает её после перезапуска Go.

## Minimal Work Path

Целевые команды из корня репозитория. Приложение ещё не реализовано.

- Build command: `npm --prefix frontend run build` и `go -C backend build -o rodnik ./cmd/rodnik`.
- Start command: `./backend/rodnik` с подключением к тестовой БД после миграций Goose.
- Primary entrypoint: `backend/cmd/rodnik/` обслуживает сборку Vue и [HTTP API](contracts/http-api.md#контракт-go-и-vue).
- Smoke path: в браузере сохранить уникальное значение, перезапустить Go с той же БД, открыть страницу в новом контексте браузера и сверить значение по идентификатору записи.
- Test command: `go -C backend test -count=1 ./...` и `npm --prefix frontend run test:smoke`. Проверка Playwright сама готовит [изолированный PostgreSQL](testing/postgresql-integration.md#изоляция), применяет миграции, запускает приложение и очищает окружение.
- Evidence: при приёмке нужны результаты сборки и проверок на чистой базе, совпадение идентификатора и значения до и после перезапуска.

## Feature Pressure Map

| Feature | Pressure | Foundation Response | Probe | Status |
|---|---|---|---|---|
| [FT-001](features/FT-001-first-family-tree.md#ft-001-ac-001) | Первая связь должна сохраниться и открыться на другом устройстве | Vue и Go используют [один контракт OpenAPI](contracts/http-api.md), Go пишет и читает через [pgx и sqlc](architecture/system-architecture.md#ad-007) | Сквозная проверка выше на вымышленных данных | Предстоит проверить |

## Deferred Decisions

| Decision | Why deferred | Trigger to revisit |
|---|---|---|
| Подключение SMS, Telegram, S3 и OpenAI | Для проверки записи и чтения внешние сервисы не нужны | При проектировании первой функции, которой нужен соответствующий сервис |

## Foundation Exit Criteria

- Клиент и сервер собираются с типами из одного OpenAPI. Сквозная проверка проходит повторно с чистой БД без внешних сервисов.
- Тестовый экран и операции доступны только при локальной проверке. Семейные данные не используются.
- Нет нерешённых проблем уровня P0 или P1, препятствующих разработке функций. После приёмки Foundation можно переходить к FT-001.
