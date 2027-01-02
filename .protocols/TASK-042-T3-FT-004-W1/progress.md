# TASK-042 · Ход

Предварительный вход завершён, исходный коммит и границы зафиксированы. Реализация и RED ещё не начинались.

## Подготовка облачного окружения

- Отдельная локальная копия и ветка созданы на e2b88fe; исходный checkout Atlas не менялся.
- `npm --prefix frontend ci --no-audit --no-fund` EXIT=0, установлено 111 пакетов согласно lockfile.
- Штатного Go/PG не было (системный `/usr/bin/go` не является компилятором); Go 1.24.4 и PostgreSQL 17.12 извлечены из официальных пакетов Debian snapshot в отдельную папку, без системной установки. Версии проверены; `ldd postgres` без отсутствующих библиотек.
- Версия Chromium Playwright 151.0.7922.34 не скачалась: CDN отвечал 403 и ECONNRESET. Доступная через Debian snapshot альтернатива headless Chromium 156.0.8078.159 извлечена локально, `--version` работает, `ldd` без отсутствующих библиотек. Тесты с альтернативным браузером обозначаем явно. Файл конфигурации запуска не входит в продукт.
- Эти действия не являются RED/GREEN или доказательством запуска PostgreSQL/браузера; их результаты фиксируем отдельно.

### Блокировка локального PostgreSQL

Изолированный диагностический запуск выполнен обычным пользователем: временная директория mode `0700`, `initdb --encoding=UTF8 --auth-local=peer --auth-host=reject` EXIT=0, `pg_ctl -o "-c listen_addresses='' -k <temporary-directory> -p 5432" -w start` EXIT=1 даже с разрешённым escalated запуском. Сервер PostgreSQL 17.12 сообщил:

```text
LOG: could not create Unix socket for address "/tmp/rodnik-diag-R2bHZg/.s.PGSQL.5432": Operation not permitted
WARNING: could not create Unix-domain socket in directory "/tmp/rodnik-diag-R2bHZg"
FATAL: could not create any Unix-domain sockets
LOG: database system is shut down
```

Сетевой TCP режим не применялся (нарушает нормативный контракт изоляции). Данная среда не позволяет выполнить реальное HTTP/PG RED или GREEN; это не результат проверки поведения приложения. Диагностический кластер удалён после завершения сервера. Нужен отдельный локальный прогон в среде с разрешёнными Unix sockets.

## AC-001 · Серверный путь и доступ

**RED до реализации:** отдельный направленный route-only тест подтвердил отсутствие маршрута (404, пустой route pattern). Реальный HTTP с действующим сеансом/своей парой не выполнен из-за описанного выше отказа PostgreSQL. Route-only RED не заменяет требуемый контрактный RED с БД.

**GREEN доступной части:** серверный BFS, read-only repeatable-read snapshot, существующий `ForTreeRead`, проверка обоих концов и чтение фактов по разрешённому treeId, направленные роли, стабильный порядок ID, предположительный шаг, завершённый брак, дополнительные биологические связи только для непосредственной пары. Route-only тест после реализации подтверждает регистрацию маршрута, пустой 401 и invalid 400; wire-тесты `unknown` без роли и данных пути, направленные/предположительные/завершённые связи. `go test -run '^$' ./...` — компиляция всех пакетов. Выборочные Go-тесты `Test(Kinship|ShortestPath|MarriagePaths|Nearest|AdditionalBiological|InvitationRoles|OlderOnSide)` — PASS. `go generate ./...` — PASS (включая sqlc 1.30.0). Ожидаемые 200 с договорным путём/403 пустые для чужого дерева и обоих чужих концов не доказаны реальным HTTP/PG. Полный `go test -count=1 ./...` не заявляется PASS.

**Замеры синтетического BFS, без порога приёмки:**

| Узлов | Первичный замер (время / байт / строк фактов) | Независимый повтор |
|---:|---|---|
| 1 000 | 3.934577 ms / 855168 B / 2359 | 1.796 ms / 855168 B / 2359 |
| 10 000 | 22.202815 ms / 8363872 B / 23624 | 19.063 ms / 8365669 B / 23624 |
| 100 000 | 298.887758 ms / 82076325 B / 236261 | 235.772 ms / 82076384 B / 236261 |

Число строк относится к фактам в памяти для BFS, не реальному количеству записей, прочитанных из PostgreSQL. Измерение DB read/time остаётся открытым; не делаем выводы о DB latency.

## AC-002 · Интерфейс, неизвестность и устаревшие ответы

[Claim-linked RED](../../.tasks/TASK-042-T3-FT-004-W1/frontend/red.md): исходный интерфейс e2b88fe, отдельный браузерный тест до его реализации; выбран портрет Марьям, ожидаемая область «Объяснение родства» и слово «Бабушка» отсутствуют (1 failed). Первоначальный инфраструктурный отказ скачивания браузера не считается RED. Вспомогательный Vitest до реализации подтвердил отсутствие модуля, не исполнение пяти сценариев.

**GREEN:** [11/11 целевых Playwright](../../.tasks/TASK-042-T3-FT-004-W1/frontend/kinship-final.log): конкретный предположительный шаг, неизвестность без роли, устаревшие 200/401/403/503 после смены пары, текущие 401/403, отдельная сетевая ошибка и повтор, возврат из приглашения при той же и сменившейся личности, обычный выбор портрета. Общий [прогон Playwright 44/44](../../.tasks/TASK-042-T3-FT-004-W1/frontend/playwright.log), [Vitest 26/26](../../.tasks/TASK-042-T3-FT-004-W1/frontend/vitest.log), [API generation](../../.tasks/TASK-042-T3-FT-004-W1/frontend/generate-api.log) и [stage build](../../.tasks/TASK-042-T3-FT-004-W1/frontend/build-stage.log) успешны. Playwright использует альтернативный локальный Chromium 156 и синтетический mock API; не подтверждает настоящие HTTP/PG полномочия.

## Независимая семантическая проверка

[Отчёт](red-verification.md): `SEMANTIC_VERDICT: semantic-concern`; доказанных материальных дефектов в просмотренном коде и доступных тестах не выявлено. Незакрытый риск — реальные проверки сеанса/чужого дерева и каждого конца, точный contract response с PostgreSQL, actual DB read count/time. Не подменять эту оценку semantic-pass. Состояние обеих задач пока не изменено.

## Независимая функциональная проверка

[verification.md](verification.md): `VERDICT: NEEDS-CLARIFICATION`. Независимые Go FT004 чистые алгоритмы, route-only и wire PASS, компиляция всех пакетов PASS; изолированный HTTP/PG fixture снова остановлен pg_ctl до SQL/HTTP, не дефект приложения и не PASS. Независимый Vitest 26/26, Playwright 45/45 (11 FT-004 + 34 регрессии, 36.7 s, mock API, альтернативный chromium 156). Первичный Playwright 44/44 был отдельным предыдущим прогоном, не итоговым независимым результатом. Функциональная проверка не выявила конкретных дефектов; обязательная реальная проверка доступа и DB-замеры открыты.

Строгая диагностика `node .memory-bank/scripts/mb-doctor.mjs --strict` — PASS (0 errors, 0 warnings, 2 info: MB_LINT_PASSED, TASK_QUEUE_SUMMARY). Эта структурная диагностика не закрывает функциональную/семантическую приёмку.

## Финальный полный Go gate после W2

[go generate](../../.tasks/TASK-042-T3-FT-004-W1/backend/final-go-generate.log) `go -C backend generate ./...` EXIT=0; исходники byte-identical, Go1.24.4/sqlc1.30.0/PostgreSQL17.12. [Полный go test](../../.tasks/TASK-042-T3-FT-004-W1/backend/final-go-test.log) `go -C backend test -count=1 ./...` EXIT=1: 31 top-level cases, все отказы на `pg_ctl` старте в access/cmd/rodnik/internal/testpostgres, других причин отказа не наблюдалось; rodnik, tree, tree/kinship PASS. Никакие фактические HTTP/DB утверждения этим не доказаны. Статус W1 `in_progress`.
