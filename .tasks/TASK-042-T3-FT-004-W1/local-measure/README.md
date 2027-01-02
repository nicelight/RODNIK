# FT-004 W1 · Чтение графа на локальной PostgreSQL

Замеры на `5396314`, Linux amd64, Intel i7-10750H, Go 1.27.4, PostgreSQL 18.7, схема 15. Данные синтетические. Для каждого размера [изолированный кластер](../../../.memory-bank/testing/postgresql-integration.md#изоляция) создан и удалён штатным `testpostgres.WithCluster`. Генерация графа повторяет ID, пересечения и прежние браки из [BenchmarkShortestPathFT004](../../../backend/tree/kinship/path_test.go).

| Людей | Строки людей + связей + браков | Всего | Чтение, мс | ServeHTTP, мс | BFS, мс | BFS, B/op |
|---:|---:|---:|---:|---:|---:|---:|
| 1 000 | 1 000 + 1 075 + 284 | 2 359 | 2,27 | 3,74 | 0,76 | 855 168 |
| 10 000 | 10 000 + 10 768 + 2 856 | 23 624 | 15,67 | 33,74 | 10,41 | 8 367 070 |
| 100 000 | 100 000 + 107 691 + 28 570 | 236 261 | 177,01 | 315,84 | 118,91 | 82 076 368 |

- Чтение измерено по фактическим результатам `KinshipPeople`, `FamilyLinks` и `FamilyMarriages` в одной read-only транзакции Repeatable Read. Время включает передачу через Unix-сокет и декодирование строк в Go. В счёт строк графа не входят проверки сеанса и членства, обращения к диску и индексам.
- В отдельном замере `ServeHTTP` обрабатывает авторизованный GET через `httptest`, включая проверку прав, свою выборку графа, поиск и выдачу JSON. Во всех 18 вызовах статус 200, найден путь с заданными концами. Задержки внешней сети и отрисовки исключены.
- Оба времени — медианы пяти повторов после одного прогрева. BFS замерен отдельно штатным бенчмарком, указаны среднее за пять повторов и выделенные байты на операцию. Эти три измерения нельзя суммировать. Порога приёмки нет.

## Воспроизведение из корня репозитория

Нужны Go, initdb и pg_ctl в PATH. Тест подключается через временный overlay без правок backend.

```bash
(
  set -eu
  overlay=$(mktemp)
  trap 'rm -f "$overlay"' EXIT
  printf '{"Replace":{"cmd/rodnik/kinship_measure_test.go":"%s/.tasks/TASK-042-T3-FT-004-W1/local-measure/kinship_measure_test.go"}}\n' "$PWD" > "$overlay"
  go -C backend test -count=1 -overlay="$overlay" -run '^TestLocalKinshipMeasure$' -v ./cmd/rodnik
  go -C backend test -count=1 -run '^$' -bench '^BenchmarkShortestPathFT004$' -benchtime=5x -benchmem ./tree/kinship
)
```
