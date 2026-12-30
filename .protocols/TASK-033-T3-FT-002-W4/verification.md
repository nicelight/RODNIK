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

## Независимая проверка · 2026-12-30

VERDICT: PASS

В объёме [FT-002-AC-011](../../.memory-bank/features/FT-002-tree-invitation.md#ft-002-ac-011) и REQ-045 сверены [прямые SDD карточки](../../.memory-bank/tasks/TASK-033-T3-FT-002-W4.task.json) и [handoff попытки 1](handoff.md#вход-exe--попытка-1). «Доступ» владеет журналом. «Дерево» после возврата операции передаёт публичному методу «Доступа» шаг и ошибку. Участник устанавливается по сеансу, запись выполняется независимо от отката. [Граф](../../.memory-bank/contracts/boundary-map.md#dependency-graph) · [Контракт журнала](../../.memory-bank/domains/account-access.md#журнал-приглашений) · [Запись](../../backend/access/invitation_issues.go#L87)

### Переиспользованные доказательства

- `backend` на `611710e` совпадает с общим прогоном на `73a1b6a` (дерево `59d3e6e2e656a67d66896c91868df0eb37e90068`). Рабочих правок и новых файлов на поверхности Go и браузерной проверки нет. Сверены OpenAPI, Fetch-типы, манифесты и штатный `invitation-issues.spec.ts`. Go-прогон показал матрицу причин с правильным временем и участником, отдельную запись отказа после отката, ровно одну запись проигравшей стороны гонки и отсутствие лишних полей или контакта. `TestInvitationIssuesFT002AC011` прошёл с чистой схемы и с заполненной версии 8 до 11, `TestInvitationIssueReasons` и `TestModuleImportsFT001AC013` также прошли. [Команды общего прогона](../../.tasks/FT-002/final-local-checks/commands.tsv) · [Go](../../.tasks/FT-002/final-local-checks/go-test.log#L102) · [Утверждения матрицы](../../backend/cmd/rodnik/invitation_issues_test.go#L125)
- Собственный целевой Chromium на тех же исходниках браузерной части дал 2/2 для AC-011 в 360×740 с touch и 1440×900, по 2,1 с. Наблюдались `cancelled` без участника, `unknown_token`, `closed`, `client_network` и `already_member` сразу при открытии с деревом. Сборка stage из того прогона прошла. Полный повтор был вне объёма. [Команда и наблюдения](../TASK-031-T3-FT-002-W2/verification.md#свежий-прогон) · [Факты 033](../TASK-031-T3-FT-002-W2/verification.md#наблюдения-для-следующих-карточек)

### Перезапуск Go

[Сценарий сверки](../../.tasks/TASK-033-T3-FT-002-W4/verify-033-restart.py.txt) использует готовые `TestBrowserCluster` и `TestAdminBrowser`. Команды из корня репозитория, `$RUN=/tmp/rv033.1zBjpz`. Go 1.25.5, PostgreSQL 18.7. Окружение очищено, Go использовал локальные зависимости, HTTP только на loopback, БД на временном Unix socket. Файл сценария был скопирован как `$RUN/restart.py`.

| Команда | UTC | Код | Время |
| --- | --- | ---: | ---: |
| `go -C backend test -c -o "$RUN/access.test" ./access` | 06:02:45 | 0 | 0,663 с |
| `go -C backend test -c -o "$RUN/rodnik.test" ./cmd/rodnik` | 06:02:46 | 0 | 0,719 с |
| `python3 "$RUN/restart.py" "$RUN"` | 06:04:00 | 0 | 1,561 с |

Первая попытка той же команды в 06:03:47 (код 1, 0,341 с) остановилась на сравнении строковых ID в JSON с числами PostgreSQL. Приведение типов в сценарии позволило сверить значения на новой чистой БД. Исторического предреализационного RED в доказательствах нет.

На одном кластере создано пять записей штатными HTTP-операциями. Процесс Go PID 44 завершился, PID 69 запустился на той же БД (`data_directory` совпал, `pg_postmaster_start_time()` сохранился). Служебное чтение через Go и pgx/sqlc вернуло 200 и тот же JSON, 5 из 5 строк. Независимая выборка SQL до и после тоже совпала по полям таблицы ниже, наличию отпечатка отдельного ключа и отсутствию контакта. [Штатное чтение](../../backend/access/list_invitation_issues.go#L9)

| ID | Время UTC | Шаг | Причина | Источник | Участник | HTTP |
| ---: | --- | --- | --- | --- | ---: | ---: |
| 1 | 06:04:00.868710 | preview | no_session | server | null | 401 |
| 2 | 06:04:00.872797 | preview | already_member | server | 1 | 409 |
| 3 | 06:04:00.875716 | login | cancelled | client | null | 204 |
| 4 | 06:04:00.886622 | accept | technical | server | 2 | 503 |
| 5 | 06:04:00.904615 | accept | revoked | server | 2 | 403 |

Отказ с откатом сохранил состояние `active`, карточки, членство и привязки. Явный отзыв вернул 204, изменил состояние на `revoked` и сохранил семейные данные. Повтор оставил отдельную запись, после перезапуска все пять прочитались без повторения запросов. Кластер и процессы остановлены, каталог удалён. Снимки и трассировка в этой HTTP-проверке не создавались, временные файлы прогона удалены.

[Отчёт 01](../../.tasks/TASK-033-T3-FT-002-W4/TASK-033-T3-FT-002-W4-S-VERIFY-final-report-docs-01.md). Следующий этап для владельца очереди — `/red-verify TASK-033-T3-FT-002-W4`.
