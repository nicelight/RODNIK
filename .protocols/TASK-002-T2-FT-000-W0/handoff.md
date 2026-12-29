# Передача TASK-002-T2-FT-000-W0

Один локальный [экран Vue](../../frontend/src/RecordCheck.vue) и [проверка Playwright](../../frontend/record-smoke.spec.ts) готовы. Карточка in_progress. [Попытка 1, RED, GREEN и состав файлов](progress.md) подтверждают [чтение на экране](../../.memory-bank/requirements.md#чтение-на-экране). Дополнительных путей, изменений границ и пропусков проверок нет. Доказательства только для справки. О предупреждениях npm см. [результаты](progress.md#результаты-попытки-1).

Из корня с Go, Node 22.22.1, npm и утилитами PostgreSQL в PATH, установленными зависимостями npm и Chromium для Playwright.

```sh
npm --prefix frontend run generate:api
npm --prefix frontend run build
go -C backend build -o rodnik ./cmd/rodnik
npm --prefix frontend run test:smoke
```

Следующий шаг оркестратора — `/verify TASK-002-T2-FT-000-W0` для независимого подтверждения. Решение о закрытии остаётся за ним.
