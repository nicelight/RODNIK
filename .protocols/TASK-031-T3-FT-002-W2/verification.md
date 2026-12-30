# Проверки
Реальные доступные проверки:
- `go -C backend generate ./...` PASS.
- `go -C backend mod tidy` PASS, исходная версия Go 1.24 сохранена.
- `npm --prefix frontend run generate:api` PASS.
- `go -C backend test -run '^$' ./...` PASS (компиляция).
- `go -C backend test -run 'TestModuleImportsFT001AC013|TestOlderOnSide|TestInvitationRoles|TestThumbnailSigner' -count=1 ./...` PASS.
- `npm --prefix frontend run build:stage` PASS.
- `cd frontend && npx --no-install vitest run src/tree` PASS, 15 тестов.
- `cd frontend && npx --no-install playwright test preview-invitation.spec.ts --list` PASS (обнаружено 2 сценария, без выполнения).
- `git diff --check` PASS.
Доказательства в .tasks/TASK-031-T3-FT-002-W2/. PostgreSQL, миграции при запуске, браузерные сценарии, actual RED/GREEN, истечение URL в тестовом S3-хранилище и независимые T3 вердикты остаются открыты. Статус planned по разрешению владельца, VERDICT PASS не заявлен.
