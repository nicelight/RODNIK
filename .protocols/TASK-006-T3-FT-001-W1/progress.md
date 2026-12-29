# Ход выполнения

## Попытка 1 · FT-001-AC-004

- accepted claim locator(s): FT-001-AC-004
- RED observation and evidence: После инициализации протокола и ready → in_progress. До правок продукта go -C backend test -count=1 ./cmd/rodnik -run ^TestStage$ → [RED](../../.tasks/TASK-006-T3-FT-001-W1/red.log), POST начала входа 404 вместо 200.
- GREEN observation and evidence: После реализации тот же запрос с тем же X-Rodnik и синтетическим Client ID дал 200. [GREEN](../../.tasks/TASK-006-T3-FT-001-W1/green.log), повтор в [полном прогоне](../../.tasks/TASK-006-T3-FT-001-W1/gates.log).

Защитные проверки расширяют тот же критерий. Без пропусков и без предложения переиспользовать доказательства.

- Вход по [Telegram Login](https://core.telegram.org/bots/telegram-login) через JS API с profile. Сервер проверяет подпись RS256 по JWKS, издателя, получателя, срок, одноразовый nonce и привязку попытки к браузеру и приложению. Подтверждённый новый ID ожидает явной регистрации. Отмена аннулирует попытку. В БД хранится постоянная уникальная привязка в самом аккаунте, канал сайта, хеши случайных ключей, время первого входа, срок и отзыв. Время БД и расчёт срока в UTC.
- Запись только у «Доступа». HTTP переводит вход, cmd/rodnik регистрирует маршруты. Нет межмодульных вызовов. W0 и stage разделены тегами OpenAPI, сборками, регистрацией и миграциями. Для проверки миграции release_marker отдельная временная БД.
- Запрос без подтверждения, неверная подпись, другая попытка, чужой получатель, просрочка, повтор, отмена и отсутствие X-Rodnik не дали сеанса. Принудительная ошибка записи сеанса откатила создание аккаунта. Два параллельных подтверждения дали один аккаунт и два сеанса. Сверка pgx/sqlc после повторной Goose и нового входа показала тот же ID, сохранённое время первого входа и новый ключ. Старый ключ после выхода отвергнут. 30 ноября → 29 февраля, за микросекунду доступ есть, на границе отказ.
- В Playwright пройдены отмена Telegram, предупреждение, отказ от регистрации, регистрация, перезапуск процесса Go с той же БД, выход и вход без повторного предупреждения. В первом прогоне запоздалый локальный запрос от первого Go попал под блокировку второго. Разрешены только два адреса локальных серверов, SDK подменён. Исправлен выход кнопки отмены за низ экрана 320×640 и добавлена проверка обеих кнопок. [Предупреждение](../../.tasks/TASK-006-T3-FT-001-W1/warning.png), [вход 1440×900](../../.tasks/TASK-006-T3-FT-001-W1/sign-in.png).
- Все семь команд карточки, go vet, bash -n, проверка файла CA и git diff --check прошли. Самоподписанный HTTPS httptest даёт в журнале диагностические сообщения при подключении Chromium. Оба сценария завершены, временные кластеры удалены. git check-ignore подтвердил исключение .env. Проверены обе сборки с синтетическими переменными сервера, затем две конфигурации в изолированной копии frontend с .env в корне и stage, ссылками на те же docs/design и node_modules. Для каждой npm run build и npm run build:stage, поиск значений через rg и diff -qr с исходными dist и dist-stage дали отсутствие значений и различий.

## Файлы

Карточка TASK-006, её .protocols и .tasks. В рабочем дереве изменения:
- .memory-bank/runbooks/stage-server.md
- backend/README.md
- backend/cmd/rodnik/stage.go
- backend/cmd/rodnik/stage_test.go
- backend/go.mod
- backend/go.sum
- backend/internal/localcheck/record_api.go
- backend/rodnik.openapi.yaml
- backend/sqlc.yaml
- deploy/Dockerfile
- deploy/compose.yaml
- deploy/stage.sh
- frontend/package-lock.json
- frontend/package.json
- frontend/src/StageShell.vue
- frontend/src/record-api.d.ts
- frontend/src/stage.ts
- frontend/tsconfig.json
- .gitignore
- backend/access/access_http.gen.go
- backend/access/db.go
- backend/access/models.go
- backend/access/telegram_http.go
- backend/access/telegram_sign_in.go
- backend/access/telegram_sign_in.sql
- backend/access/telegram_sign_in.sql.go
- backend/access/telegram_sign_in_test.go
- backend/migrations/00001_telegram_sign_in.sql
- frontend/src/access/TelegramSignIn.vue
- frontend/telegram-sign-in.spec.ts

Дополнения к touched_files нужны для зависимости OIDC, генерации, типов теста, стилей оболочки, передачи Client ID и корневых сертификатов для HTTPS в scratch, документации запуска. Дополнительного ограничения путей нет. Запрещённая область не затронута. Исходные изменения сохранены. Решений, требующих владельца, нет.
