# Передача
TASK-033 ручная реализация подготовлена, статус planned оставлен по согласованному решению. Таблица `invitation_issues`: id bigint identity DESC sortable, occurred_at timestamptz, step, reason, source, account_id nullable (RODNIK id), feedback_key_hash nullable unique. Канонические коды в account-access.md#журнал-приглашений. Нет токена приглашения, его отпечатка, дерева/карточки, контакта или исключения в записи.
TASK-034: админская выборка только через действующий служебный сеанс, фильтры и пагинация; добавить проверенное Telegram username у аккаунта по собственной карточке задачи. TASK-035: ключ секретен, сопоставлять через SHA-256 только с feedback_key_hash; контакт у конкретной попытки. UI refs feedbackKey в TreeInvitation/TelegramSignIn/InviteRelative и helper invitationIssues.ts. В частности 401 сейчас очищает предыдущий экран через expired; обработку доступного ключа при отказе/до входа согласовать с формой 035, не удерживая предыдущие закрытые данные. Не записывать секреты в артефакты.
На итоговой ветке в среде с AF_UNIX и временным PostgreSQL:
```sh
go -C backend generate ./...
npm --prefix frontend ci
npm --prefix frontend run generate:api
go -C backend test -count=1 -run '^TestInvitationIssuesFT002AC011$' ./cmd/rodnik
go -C backend test -count=1 ./...
npm --prefix frontend run build:stage
(cd frontend && npx playwright install chromium && npx playwright test invitation-issues.spec.ts --reporter=list)
npm --prefix frontend run test:smoke
```
Проверить actual T3 доказательства, отдельную запись после отката, проигравшую сторону гонки, приватность ответов/строк, запись до кнопки принятия и отсутствие следов обычного входа в журнале приглашений. Выполнить независимые /verify и /red-verify, затем решение оркестратора. Не закрывать на основании компиляции.

## Вход `/exe` · попытка 1

`/exe TASK-033-T3-FT-002-W4` сверил ручную реализацию с карточкой, план и закрытую TASK-032. Статус переведён `ready → in_progress`. [Доказательства и оставшаяся проверка](progress.md#вход-exe--попытка-1) переданы в `/verify TASK-033-T3-FT-002-W4`. Нужна сверка записей AC-011 после перезапуска Go на той же временной БД.

Независимая проверка завершена. Новый процесс Go прочитал те же пять записей, включая отказ с откатом и повтор после отзыва. [Протокол и выборка](verification.md#независимая-проверка--2026-12-30) · [Отчёт 01](../../.tasks/TASK-033-T3-FT-002-W4/TASK-033-T3-FT-002-W4-S-VERIFY-final-report-docs-01.md)
