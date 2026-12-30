# Передача
TASK-029 реализация и тесты подготовлены, статус in_progress. Проверить на машине с AF_UNIX (Go/sqlc, PostgreSQL initdb/pg_ctl/psql, npm ci, Playwright Chromium), без изменения изоляции. Неподтверждённый RED не считать наблюдением. Запускать на итоговой ветке по решению владельца:
```sh
go -C backend generate ./...
npm --prefix frontend ci
npm --prefix frontend run generate:api
go -C backend test -count=1 -run '^TestCreateInvitationFT002AC005$' ./cmd/rodnik
go -C backend test -count=1 ./...
npm --prefix frontend run build:stage
(cd frontend && npx playwright install chromium && npx playwright test invite-relative.spec.ts --reporter=list)
npm --prefix frontend run test:smoke
```
Сопоставить фактические строки и счётчики без раскрытия секретов, сценарии мобильный/широкий и отсутствие доступа; независимые /verify и /red-verify после получения реальных свидетельств. Не выдавать закрытие до решения оркестратора.
