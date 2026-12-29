# Передача TASK-002-T2-FT-000-W0

[Задача закрыта](../../.memory-bank/tasks/TASK-002-T2-FT-000-W0.task.json). [Независимая проверка](verification.md) подтвердила [чтение на экране](../../.memory-bank/requirements.md#чтение-на-экране) после перезапуска Go. [Экран Vue](../../frontend/src/RecordCheck.vue) и [проверка Playwright](../../frontend/record-smoke.spec.ts) работают локально. [Результаты попытки 1](progress.md) содержат состав файлов, RED, GREEN и предупреждения npm.

Из корня с Go, Node 22.22.1, npm и утилитами PostgreSQL в PATH, установленными зависимостями npm и Chromium для Playwright.

```sh
npm --prefix frontend run generate:api
npm --prefix frontend run build
go -C backend build -o rodnik ./cmd/rodnik
npm --prefix frontend run test:smoke
```

[Итоговая приёмка Foundation](../TASK-003-T2-FT-000-W0/verification.md) прошла на двух чистых БД.
