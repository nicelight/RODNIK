# Миграции PostgreSQL

Команда `./backend/rodnik -migrate` из корня проекта применяет SQL-миграции Goose
из этого каталога. До первой продуктовой миграции создаётся только таблица
`goose_db_version`. Миграции локальной проверки остаются в `internal/testpostgres`.
