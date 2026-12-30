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

## Попытка 2 · 2026-12-30 · FT-002-AC-005

- `npm --prefix frontend run build:stage` — типы Vue и сборка прошли.
- `cd frontend && npx --no-install playwright test invite-relative.spec.ts --workers=1 --reporter=list --output=/tmp/rodnik029-playwright` — два независимых запуска с чистым временным PostgreSQL, по 1 из 1 за 6,1 и 5,3 с. В каждом запуске 360×740 и 1440×900, готовая и новая карточки. Все четыре POST вернули 201, русский текст содержал точную ссылку, буфер совпал с текстом. Для каждой ссылки по отпечатку, карточке и дереву найдена одна запись, всего четыре. Каталог кластера удалён.
- `go -C backend test -count=1 -run '^TestCreateInvitationFT002AC005$' -v ./cmd/rodnik` — прошли upgrade=false и upgrade=true за 1,52 с.
- Использованы Go 1.25.5 и кэш модулей из [общего прогона](../../.tasks/FT-002/final-local-checks/summary.md), PostgreSQL 18, локальный Chromium. Генерацию, полный Go и полный smoke на повторе не запускали.
