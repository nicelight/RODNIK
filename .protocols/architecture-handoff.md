# RODNIK V1 · От архитектуры к Foundation

**Следующий шаг — `/foundation-to-tasks`.** Владелец утвердил [Foundation](../.memory-bank/foundation.md). Первоначальный `/spec-design` завершён. На момент передачи [очередь задач](../.memory-bank/tasks/index.json) пуста, приложения ещё нет.

## С чего начать

> Ты ARCHITECTOR. Подготовь по `/foundation-to-tasks` минимальную очередь задач для одной локальной проверки Vue → Go → PostgreSQL. Сверь принятые решения с Memory Bank. Ограничь работу планированием Foundation.

1. Выполни [Prime before work](../AGENTS.md#prime-before-work), проверь `git status --short` и прочитай [локальный навык](../.agents/skills/foundation-to-tasks/SKILL.md).
2. Сверь [готовность архитектуры](../.memory-bank/spec-backbone.md#global-backbone-status), [Gate Anchors](../.memory-bank/foundation.md#gate-anchors) и очередь. Если вместо `pending_foundation_to_tasks` уже указан ID итоговой задачи, продолжай по существующему плану.
3. До составления задач прочитай [схему задачи](../.memory-bank/schemas/task.schema.json) и [правила уровней](../.memory-bank/workflows/tier-policy.md). После формирования очереди проверь её командой `node .memory-bank/scripts/mb-doctor.mjs --strict`.

## Что входит в Foundation

[Один сквозной сценарий](../.memory-bank/foundation.md#minimal-work-path). Экран Vue сохраняет вымышленную запись через Go в изолированный PostgreSQL. После перезапуска Go новый контекст браузера читает из той же БД запись с тем же идентификатором и значением. Проверка повторяется на чистой БД.

- [Клиент Vue 3 и TypeScript](../.memory-bank/architecture/frontend-architecture.md#стек) — `frontend/`. [Точка входа Go](../.memory-bank/architecture/system-architecture.md#main-architecture-units) — `backend/cmd/rodnik/`.
- [Один OpenAPI для Vue и Go](../.memory-bank/contracts/http-api.md#контракт-go-и-vue). [PostgreSQL, Goose, pgx и sqlc](../.memory-bank/architecture/system-architecture.md#ad-007). [Изоляция БД и очистка](../.memory-bank/testing/postgresql-integration.md#изоляция).
- Тестовый экран и операции доступны только локально. Подключение SMS, Telegram, S3 и OpenAI остаётся за пределами Foundation. К [первой связи в дереве](../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-001) переходим после [приёмки основы](../.memory-bank/foundation.md#foundation-exit-criteria).

## Что уже принято

На 29 декабря 2026 года (`a82d5fc`) [все 16 областей](../.memory-bank/spec-backbone.md#backbone-area-matrix) согласованы, статус `complete`, Planning Revision 1. [Решения AD-001–AD-018](../.memory-bank/architecture/system-architecture.md#architecture-spine) и [реестр спецификаций](../.memory-bank/spec-index.md#spec-registry) определяют архитектуру V1.

- [Пять модулей](../.memory-bank/contracts/boundary-map.md#modules) в одном приложении Go. [Пилот](../.memory-bank/architecture/system-architecture.md#запуск-пилота) на одном сервере в Таджикистане.
- [Сеансы](../.memory-bank/contracts/resource-access.md#серверные-сеансы) сайта и Mini App отсчитывают 10 суток отдельно. [Права человека](../.memory-bank/contracts/resource-access.md#авторство-и-вход) возвращаются через «Это я» в прежней карточке.
- [Файлы](../.memory-bank/contracts/archive-files.md) загружаются напрямую в закрытое S3-совместимое хранилище. [Ссылка на чтение](../.memory-bank/contracts/resource-access.md#выдача-файла) действует пять минут.
- [Telegram-бот](../.memory-bank/contracts/telegram-bot.md) принимает сообщения через webhook. Инференс для распознавания речи, подписей и вопросов идёт через [OpenAI API](../.memory-bank/contracts/voice-processing.md#openai-api).
- [Отложенные решения](../.memory-bank/spec-backbone.md#open-design-questions) не мешают Foundation. До создания очереди строгая проверка сообщает `TASK_INDEX_EMPTY`.

## Как работать с владельцем

Пиши по-русски, кратко. Применяй KISS и решай обычные детали самостоятельно. Если существенный выбор блокирует работу, задай один вопрос прямо в чате и объясни последствие для семьи. Интерактивные опросы не используй.

Внешний поиск поручай сабагентам. По просьбе владельца пока не ищи провайдеров и не включай юридические вопросы в проектирование. Новые ключевые документы добавляй в соответствующие индексы. Сжатием контекста управляет владелец. Без поручения не коммить.
