# Проверки
Доступные проверки фактически выполнены:
- `go -C backend generate ./...` PASS ([лог](../../.tasks/TASK-029-T3-FT-002-W1/generate.log), пустой stdout).
- `npm --prefix frontend run generate:api` PASS.
- `go -C backend test -run '^$' ./...` PASS (компиляция, без запуска тестов).
- `go -C backend test -count=1 -run 'TestModuleImportsFT001AC013|TestOlderOnSide' ./...` PASS.
- `npm --prefix frontend run build:stage` PASS.
- `cd frontend && npx --no-install vitest run src/tree` PASS, 15 тестов.
- `cd frontend && npx --no-install playwright test invite-relative.spec.ts --list` PASS (только обнаружение сценария).
- `git diff --check` PASS.
Остальные gates, фактическое RED/GREEN, хранилище, миграции, проверка повторного запуска и UI Playwright не подтверждены. Нет VERDICT PASS. Статус in_progress.
