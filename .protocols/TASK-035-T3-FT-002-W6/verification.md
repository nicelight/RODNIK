# Проверки
Доступные проверки фактически выполнены:
- `go -C backend generate ./...` PASS.
- `npm --prefix frontend run generate:api` PASS.
- `go -C backend test -run '^$' ./...` PASS. Черновая компиляция до завершения генерации была неуспешна (go-compile-fixed.log), исправлена и повторена; итоговый go-compile.log PASS.
- `go -C backend test -run 'TestInvitationFeedbackFormat|TestInvitationIssueFilterFormat|TestInvitationIssueReasons|TestInvitationRevokeHTTPFormat|TestAcceptInvitationHTTPFormat|TestModuleImportsFT001AC013' -count=1 ./...` PASS.
- `npm --prefix frontend run build:stage` PASS.
- `cd frontend && npx --no-install vitest run src/tree` PASS, 15 тестов.
- `cd frontend && npx --no-install playwright test invitation-feedback.spec.ts --list` PASS, 2 сценария обнаружены.
- `git diff --check` PASS.
Отдельные доказательства .tasks/TASK-035-T3-FT-002-W6. PostgreSQL, миграции при запуске, конкуренция/откат, проверка доступа после перезапуска, Playwright и actual RED/GREEN не выполнялись из-за известного запрета AF_UNIX. Статус planned сохраняется по решению владельца; VERDICT PASS не заявлен.
