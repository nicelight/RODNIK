# Передача TASK-001-T3-FT-000-W0

Сервер и вспомогательная команда PostgreSQL готовы для независимой проверки. [Сборка и запуск](../../backend/README.md) выполняются из корня. Генерация — `go -C backend generate ./...`, сборка — `go -C backend build -o rodnik ./cmd/rodnik`, проверка — `go -C backend test -count=1 ./...`.

Для Playwright открыть stdin у `go -C backend run ./cmd/testpostgres`, прочесть первую строку stdout, передать её как каталог в `./backend/rodnik -local-test <каталог>`. Первая строка stdout приложения содержит адрес. Останавливать только приложение перед повторным запуском с тем же каталогом. После проверки остановить приложение, закрыть stdin вспомогательной команды и дождаться кода 0. API и файлы frontend/dist обслуживает один процесс Go.

[Доказательства попытки 1](progress.md#claim-linked-red--green) не заявлены для автоматического переиспользования. Нет отступлений от заявленных путей и открытых блокеров. Продуктовые задачи не затронуты. Далее оркестратору провести `/verify TASK-001-T3-FT-000-W0`, затем `/red-verify TASK-001-T3-FT-000-W0`. Закрытие остаётся у оркестратора.

## Файлы реализации
- backend/.gitignore
- backend/README.md
- backend/cmd/rodnik/local_server_test.go
- backend/cmd/rodnik/main.go
- backend/cmd/testpostgres/main.go
- backend/go.mod
- backend/go.sum
- backend/internal/localcheck/db.go
- backend/internal/localcheck/models.go
- backend/internal/localcheck/probe_records.sql
- backend/internal/localcheck/probe_records.sql.go
- backend/internal/localcheck/record_api.go
- backend/internal/localcheck/record_http.gen.go
- backend/internal/testpostgres/migrations/00001_create_probe_records.sql
- backend/internal/testpostgres/test_cluster.go
- backend/internal/testpostgres/test_cluster_test.go
- backend/internal/testpostgres/test_migrations.go
- backend/rodnik.openapi.yaml
- backend/sqlc.yaml
