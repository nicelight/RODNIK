# Проверки
Реальные доступные проверки:
- `go -C backend generate ./...` PASS.
- `npm --prefix frontend run generate:api` PASS.
- `go -C backend test -run '^$' ./...` PASS после устранения конфликта имени generated SQL.
- `go -C backend test -run 'TestInvitationIssueReasons|TestModuleImportsFT001AC013|TestOlderOnSide|TestInvitationRoles|TestThumbnailSigner' -count=1 ./...` PASS.
- `npm --prefix frontend run build:stage` PASS.
- `cd frontend && npx --no-install vitest run src/tree` PASS (15 тестов).
- `cd frontend && npx --no-install playwright test invitation-issues.spec.ts --list` PASS (2 сценария, только discovery).
- `git diff --check` PASS.
PostgreSQL, миграции, гонка, устойчивость журнала после перезапуска и Playwright не выполнялись вследствие AF_UNIX EPERM. Actual RED не получен, полный прогон на итоговой версии отложен по решению владельца. Статус planned не менялся; VERDICT PASS не заявлен.

- QA: исправлены nil-service POST форматные тесты: parser/service проверяются без PostgreSQL, прежние HTTP статусы и минимальный feedback envelope проверяются в изолированном TestInvitationIssuesFT002AC011. Targeted Go unit PASS (format-regression.log). Playwright повторного принятия ожидает code + feedbackKey, сценарий журнала ожидает отрисовку дерева перед навигацией. Реальный PostgreSQL/Playwright по-прежнему отложены.
