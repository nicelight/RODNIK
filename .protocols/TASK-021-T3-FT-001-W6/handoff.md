# TASK-021-T3-FT-001-W6

Попытка 1, in_progress. Подготовка только при старте Go с -stage и парой настроек. Публичный POST только для входа. 16 мест в двух семьях закреплены за первоначальными логинами. Перестановка и замена логинов после инициализации вызывают отказ запуска, общий пароль можно изменить. Нет настроек — нет подготовки и входа. Действующие настройки не менялись.

## Изменения
- backend/tree/stage_families.{go,sql,sql.go} ведёт транзакцию по AD-006. По ребру Дерево → Доступ публичная PrepareStageMember выполняет запись в той же транзакции. backend/access/stage_sign_in.{go,sql,sql.go}, backend/migrations/00006_stage_accounts.sql, backend/sqlc.yaml. Схема разделяет Telegram и тестовую привязку, хранит хеш логина. Данных в миграции нет.
- backend/cmd/rodnik/stage.go, backend/rodnik.openapi.yaml, backend/access/access_http.gen.go, frontend/src/record-api.d.ts, frontend/src/access/StageSignIn.vue. Дополнительно frontend/src/{stage.ts,access/TelegramSignIn.vue} для маршрута /stage, перехода, статуса сеанса и выхода, backend/access/admin_http.go для общего разбора пары и backend/access/telegram_sign_in.{go,sql,sql.go} для выдачи обычного сеанса и сохранения типа Telegram ID в sqlc.
- В тестах backend/cmd/rodnik/{stage_families_test.go,admin_sign_in_test.go}, frontend/{browser-site.ts,stage-sign-in.spec.ts,package.json} добавлен изолированный запуск и сценарий в test:smoke. В deploy/compose.yaml переданы переменные для Go, порядок ввода описан в .memory-bank/runbooks/stage-server.md. Реального запуска Compose, выкладки и проверок на физических устройствах не было.
- Ограничения путей нет, запрещённая область не затронута. Статус только в карточке, общий checkpoint оставлен владельцу.

## Проверка
[Оба утверждения, RED/GREEN, команды и ограничения](progress.md). Результаты исполнителя без заявки на reuse. Следующий шаг /verify TASK-021-T3-FT-001-W6 на одноразовых БД, затем /red-verify для T3.

## Попытка 2 — исправление отзыва
После [semantic-fail первой попытки](red-verification.md) и разрешения /autopilot в backend/access/stage_sign_in.{go,sql,sql.go} добавлен синхронный отзыв сеансов только аккаунтов со stage_key. В backend/cmd/rodnik/stage.go при запуске без обеих настроек HTTP открывается лишь после успешного отзыва. Штатные операции уже проверяют revoked_at при обращениях. Новый вход после возврата настроек создаёт новый сеанс. Уточнена инструкция .memory-bank/runbooks/stage-server.md.

Регрессия в backend/cmd/rodnik/stage_families_test.go. Дополнительно в backend/cmd/rodnik/stage_test.go при потере БД проверяется отказ запуска и ответ 503 уже созданного обработчика. Транзакция подготовки семей и границы модулей не менялись. Запрещённая область не затронута. Отчёты первой попытки сохранены как история. [Проверки попытки 2](progress.md#попытка-2) без заявки на reuse. Статус in_progress. Далее повторить /verify TASK-021-T3-FT-001-W6 и /red-verify на локальных одноразовых БД.
