# Передача

## Попытка 1 · 2026-12-30

Повторное открытие FT-002-AC-006 исправлено. [Проверки и команды](progress.md#попытка-1--повторное-открытие-ft-002-ac-006) включают исходный отказ и 12 успешных прогонов. Статус in_progress. Следующий шаг — `/verify TASK-031-T3-FT-002-W2` для независимой проверки всей карточки, затем `/red-verify`. Полный smoke и генерация в этой попытке не запускались.

## Историческая передача ручной реализации
TASK-031 ручная реализация подготовлена, карточка planned не изменена (зависимости не закрыты). Контракт 031: `POST /api/tree/invitations/preview`, `InvitationPreview{inviterName?,inviterRole?,recipientRole?,thumbnailUrl?}`. Ошибка 409 `code: already_member`. `backend/access.PreviewInvitation` возвращает разрешённый контекст; TASK-032 должен отдельно повторно проверить и потребить приглашение атомарно, не использовать предпросмотр как подтверждение.
UI `TreeInvitation.vue` получает токен через `TelegramSignIn.vue`, закрытие очищает токен. Для принятия добавить явное действие `Это я` только после успешного preview.
Конфигурация подписи stage: все или ни одного из `S3_ENDPOINT` (HTTPS), `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`; фактические значения не задавали, поставщик/выкладка не выбирались. При bound thumbnail без signer — 503; не заменять fake URL в production. Браузерные/HTTP тесты используют только фикстурный signer; реальные секреты не нужны.
На итоговой ветке на машине с AF_UNIX и временным PostgreSQL:
```sh
go -C backend generate ./...
npm --prefix frontend ci
npm --prefix frontend run generate:api
go -C backend test -count=1 -run '^TestPreviewInvitationFT002AC006$' ./cmd/rodnik
go -C backend test -count=1 ./...
npm --prefix frontend run build:stage
(cd frontend && npx playwright install chromium && npx playwright test preview-invitation.spec.ts --reporter=list)
npm --prefix frontend run test:smoke
```
Проверить отсутствие лишних данных, состояние и членство, локальную фикстуру хранения и срок 5 минут (unit уже проверяет X-Amz-Expires=300, реальный отказ хранилища после срока ещё не проверен). Независимые /verify и /red-verify; status не менять до решения оркестратора. Actual RED отсутствует по согласованному ограничению среды.
