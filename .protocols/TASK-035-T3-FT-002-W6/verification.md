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

- QA correction: stale delayed login report key is guarded by active component + attempt revision and token identity; synchronous popup failure waits for journal response before Retry, SDK call stays synchronous before any await. Updated both mobile/wide browser scenarios to hold first client-error response, assert Retry/feedback unavailable until release, then assert old feedback clears on retry. Final Vue build, 15 vitest, Playwright --list 2 PASS; actual browser run deferred.

## Независимая проверка · 2026-12-30

VERDICT: PASS

Покрыты [FT-002-AC-013](../../.memory-bank/features/FT-002-tree-invitation.md#ft-002-ac-013) и относящиеся к нему части REQ-043/045. Основание — [прямые SDD карточки](../../.memory-bank/tasks/TASK-035-T3-FT-002-W6.task.json), [handoff попытки 1](handoff.md#вход-exe--попытка-1), контракт [обращения](../../.memory-bank/contracts/http-api.md#обращение-разработчикам) и [служебного чтения](../../.memory-bank/contracts/http-api.md#журнал-приглашений). «Доступ» связывает пару с одной записью по отпечатку ключа, блокирует и меняет только эту строку, а при чтении проверяет служебный сеанс. HTTP принимает только три поля, использует `X-Rodnik` и возвращает пустое тело. Семейные данные остаются в своих модулях. [Владелец журнала](../../.memory-bank/contracts/boundary-map.md#modules) · [Запись](../../backend/access/invitation_feedback.go#L46) · [Чтение](../../backend/access/list_invitation_issues.go#L9)

### Доказательства и эквивалентность

- С текущим checkout совпали пути, режимы и SHA-256 всех 221 файла итогового манифеста `backend/frontend`. Совпал и tracked diff к `611710e`, включая правку локатора TASK-034. 150 серверных файлов совпали с полным Go-прогоном на `73a1b6a` по дереву `59d3e6e2e656a67d66896c91868df0eb37e90068` и манифесту `bba1458397bc7885160cf01e6b27ab04a2b533a2aed0394b33bed2d3e95ae375`. [Снимок](../../.tasks/FT-002/final-local-checks/final/summary.md#снимок) · [Манифест](../../.tasks/FT-002/final-local-checks/final/product-manifest.tsv)
- Итоговый `npm --prefix frontend run test:smoke -- --workers=2 --output "$RUN/smoke-output"` дал 29/29 за 65,067 с, в том числе AC-013 на 360×740 с touch за 5,8 с и на 1440×900 за 5,0 с. Генерация Go/sqlc и Fetch, сборка stage с vue-tsc прошли. Собственный независимый целевой Chromium ранее подтвердил те же сценарии в двух профилях (21,0 с и 3,6 с). [Итоговые команды](../../.tasks/FT-002/final-local-checks/final/commands.tsv) · [Smoke](../../.tasks/FT-002/final-local-checks/final/smoke.log#L16) · [Собственный прогон](../TASK-031-T3-FT-002-W2/verification.md#наблюдения-для-следующих-карточек)
- Полный `go -C backend test -count=1 -v ./...` дал код 0 за 38,799 с. `TestInvitationFeedbackFormat`, `TestInvitationFeedbackFT002AC013`, проверка границ модулей и изоляция прошли. Проверены чистая миграция и заполненная схема 10 → 11. У старой записи оба поля остались пустыми. Во всех прогонах использованы вымышленные данные, локальные подмены и временный PostgreSQL. [Go](../../.tasks/FT-002/final-local-checks/go-test.log#L21) · [Миграция с данными](../../backend/access/invitation_feedback_test.go#L50)

### Наблюдения AC-013

| Сценарий | Подтверждённый результат |
| --- | --- |
| Добровольная отправка и повтор | Пары отправлены до и после входа, а также после 401 предпросмотра. Закрытие другой ошибки оставило строку с пустым контактом. При потере уже зафиксированного ответа форма сохранила введённую пару, точный повтор дал 204 и одну запись. [Браузер](../../frontend/invitation-feedback.spec.ts#L77) |
| Вход, смена сеанса и выход | Задержанный результат предыдущей попытки не восстановил старую форму после повтора входа. При 401 прежний предпросмотр скрылся, фрагмент был пуст, форма позволила передать обращение к текущему `no_session`. По коду обычный выход очищает контекст приглашения и ключ формы, а размонтирование удаляет черновик. При выходе из админки строки скрылись, GET вернул 401 с пустым телом. [Вход и 401](../../frontend/invitation-feedback.spec.ts#L63) · [Обычный выход](../../frontend/src/access/TelegramSignIn.vue#L158) · [Размонтирование формы](../../frontend/src/access/InvitationFeedback.vue#L12) |
| Точное связывание и запрет замены | Точный повтор дал 204, замена принятой пары — 409, при гонке один запрос получил 204, другой 409, сохранилась одна целая пара. Подстановка ID журнала, токена приглашения и ключа другого окружения получила 403. В PostgreSQL обе разные пары совпали с отправленными. Запись ограничена таблицей журнала, число аккаунтов, сеансов и привязок осталось прежним. [Go/HTTP и SQL](../../backend/access/invitation_feedback_test.go#L105) |
| Служебное чтение после перезапуска | После завершения пользовательского Go-процесса отдельно запущенный Go-процесс админки на той же БД прочитал через pgx/sqlc все три обращения с точными парами. HTML-сообщение показано текстом, телефон копируется вручную без изменений. Публичного чтения нет. В Go-пробе семейный сеанс получил 403, отсутствующий, просроченный и чужой служебный сеансы — 401 с пустым телом. [Браузер после перезапуска](../../frontend/invitation-feedback.spec.ts#L107) · [Go-проверка изоляции чтения](../../backend/access/invitation_feedback_test.go#L167) |

Новые прогоны не потребовались. Исторического предреализационного RED в доказательствах нет. [Отчёт 01](../../.tasks/TASK-035-T3-FT-002-W6/TASK-035-T3-FT-002-W6-S-VERIFY-final-report-docs-01.md). Следующий этап для владельца очереди — `/red-verify TASK-035-T3-FT-002-W6`.
