---
description: Лог изменений Memory Bank.
status: active
---
# Changelog

## [2026-12-29] Wave 0 — локальная проверка записи и чтения

- [Foundation](foundation.md#minimal-work-path) позволяет проверить без внешних сервисов, что Vue после перезапуска Go читает из PostgreSQL ту же запись. [Тестовые операции](contracts/http-api.md#тестовая-запись) доступны только в локальном режиме с [изолированной БД](testing/postgresql-integration.md#изоляция).

## [2026-12-27] Initial setup
- Created Memory Bank skeleton
- Seeded core docs (product, requirements, testing, task registry)
