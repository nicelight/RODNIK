# Проверки
Доступные проверки фактически выполнены:
- `go -C backend generate ./...` PASS ([лог](../../.tasks/TASK-029-T3-FT-002-W1/generate.log), пустой stdout).
- `npm --prefix frontend run generate:api` PASS.
- `go -C backend test -run '^$' ./...` PASS (компиляция, без запуска тестов).
- `go -C backend test -count=1 -run 'TestModuleImportsFT001AC013|TestOlderOnSide' ./...` PASS.
- `npm --prefix frontend run build:stage` PASS.
- `cd frontend && npx --no-install vitest run src/tree` PASS, 15 тестов.
- `cd frontend && npx --no-install playwright test invite-relative.spec.ts --list` PASS (только обнаружение сценария).
- `git diff --check` PASS.
Остальные gates, фактическое RED/GREEN, хранилище, миграции, проверка повторного запуска и UI Playwright не подтверждены. Нет VERDICT PASS. Статус in_progress.

## Попытка 2 · 2026-12-30 · FT-002-AC-005

- `npm --prefix frontend run build:stage` — типы Vue и сборка прошли.
- `cd frontend && npx --no-install playwright test invite-relative.spec.ts --workers=1 --reporter=list --output=/tmp/rodnik029-playwright` — два независимых запуска с чистым временным PostgreSQL, по 1 из 1 за 6,1 и 5,3 с. В каждом запуске 360×740 и 1440×900, готовая и новая карточки. Все четыре POST вернули 201, русский текст содержал точную ссылку, буфер совпал с текстом. Для каждой ссылки по отпечатку, карточке и дереву найдена одна запись, всего четыре. Каталог кластера удалён.
- `go -C backend test -count=1 -run '^TestCreateInvitationFT002AC005$' -v ./cmd/rodnik` — прошли upgrade=false и upgrade=true за 1,52 с.
- Использованы Go 1.25.5 и кэш модулей из [общего прогона](../../.tasks/FT-002/final-local-checks/summary.md), PostgreSQL 18, локальный Chromium. Генерацию, полный Go и полный smoke на повторе не запускали.

## Независимая функциональная проверка · 2026-12-30

Проверен FT-002-AC-005 в границах карточки TASK-029 и REQ-002, REQ-026, REQ-027. Карточка есть в индексе, план соответствует Planning Revision 2, зависимость TASK-016 завершена. Сверены все прямые SDD карточки. В частности, «Дерево» проверяет и блокирует карточку, координирует транзакцию и вызывает публичную операцию «Доступа». «Доступ» проверяет сеанс, членство и занятость, сохраняет отпечаток и выдаёт токен. Это зарегистрированная строка «Дерево → Доступ», контракт «Полномочия на действие». Go HTTP пользуется общим OpenAPI. Vue использует существующие поиск и добавление карточки, Fetch с `X-Rodnik` и русский текст i18next в текстовом поле и буфере. [Граф](../../.memory-bank/contracts/boundary-map.md#dependency-graph) · [Контракт](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие) · [Операция Go](../../backend/tree/create_invitation.go) · [Операция «Доступа»](../../backend/access/issue_invitation.go)

### Исполнительское доказательство и регрессия

- Решение владельца снимает требование исторического RED. Сохранено наблюдение на реализации FT-002 до правки Astra. POST возвращал 201, отдельная ссылка была валидна, но сообщение и буфер содержали HTML-сущности вместо слешей. Текущее исправление отключает HTML-экранирование только для интерполяции ссылки в plain text. [Решение владельца](../FT-002/plan.md#решение-владельца-2026-12-29) · [Воспроизведение регрессии](../../.tasks/FT-002/final-local-checks/summary.md#копируемый-текст--029) · [Передача Astra](handoff.md)

### Сверенные результаты общего прогона

- База сверки `73a1b6a8a024e2be98d2f42cfbeee9c9cf67a8e8`, Git-дерево `62066cc6256b584fbd8c5f0d0db0624c6e7f5f59`. Дерево `backend` совпало с общим прогоном (`59d3e6e2e656a67d66896c91868df0eb37e90068`), включая генераторы, Go, миграции, OpenAPI и зависимости. Единственная разница в исходниках браузера — `frontend/src/tree/InviteRelative.vue`, SHA-256 `43fbbb814ee5a0a9a0a55726d7e5228048fe93a08c6b6ae6d91713075df83dc8`. Содержимое всех tracked-файлов проверенных каталогов сверено с изолированной копией. [Отпечатки исходников и SDD](../../.tasks/TASK-029-T3-FT-002-W1/verify-029-source-fingerprints.txt)
- Переиспользованы успешные `go -C backend generate ./...` (37,606 с, выход 0, пустой tracked diff после генерации) и полный `go -C backend test -count=1 -v ./...` (38,799 с, выход 0), включая PostgreSQL и границы модулей. Полный smoke общего прогона завершился 20/29. Здесь повторён его сценарий FT-002-AC-005. [Команды общего прогона](../../.tasks/FT-002/final-local-checks/commands.tsv) · [Общий журнал Go](../../.tasks/FT-002/final-local-checks/go-test.log)
- При финальной сверке checkout HEAD `f583fe45ce9fe0c1a20311fa75f35ecd4be73379` уже содержал проверенное изменение. Отпечаток компонента совпал, diff исходников checkout к этому HEAD пуст. [Итоговая сверка](../../.tasks/TASK-029-T3-FT-002-W1/verify-029-source-fingerprints.txt)

### Повторные проверки и независимые пробы

| Команда | Длительность | Результат |
| --- | ---: | --- |
| `npm --prefix frontend run generate:api` | 1,515 с | 0, сгенерированные типы совпали |
| `npm --prefix frontend run build:stage` | 6,173 с | 0, vue-tsc и Vite |
| `npm --prefix frontend run test:smoke -- --grep FT-002-AC-005 --workers=1 --trace=off --output "$RUN/smoke-complete-output"` | 13,811 с | 0, 1/1, два размера окна × два вида карточки |
| `cd frontend && npx --no-install playwright test verify029.probe.spec.ts --workers=1 --trace=off --output "$RUN/probe-frontend-output" --reporter=list` | 8,439 с | 0, 1/1, четыре сравнения буфера, HTTP, PostgreSQL и новый процесс Go |
| `go -C backend test -count=1 -run '^Test(CreateInvitationFT002AC005\|ModuleImportsFT001AC013\|Isolation)$' -v ./...` | 3,221 с | 0, миграции с нуля и с заполненной версии 6 до 11, проверка границ и изоляции |

- Chromium 151.0.7922.34, 360×740 с touch и 1440×900. Вошёл член семьи, который не создавал дерево. Для существующей и новой карточек в каждом профиле POST с `treeId` и `cardId` вернул 201. Отдельная ссылка содержала токен во фрагменте. Русский текст содержал точную ссылку, фактический буфер совпал с текстом. Все четыре строки PostgreSQL совпали по отправителю, дереву, карточке, человеку и отпечатку.
- Чужая карточка, чужое дерево и занятая карточка дали 403, лишнее поле 400, запрос без сеанса 401, отказ записи 503. Снимки данных дерева и приглашений до и после отказов совпали. После перезапуска Go на том же PostgreSQL через pgx/sqlc прочитаны все четыре приглашения. Выход вернул 204, запрос со старой cookie — 401. Повтор Goose сохранил данные. В кластере были только вымышленные записи и подмена Telegram. Приложение работало на HTTPS loopback, БД через отдельный Unix socket без TCP. Временные кластеры и шесть каталогов вывода этого прогона удалены. Оставшихся скриншотов и сырых трассировок — 0.
- [Отчёт и воспроизведение](../../.tasks/TASK-029-T3-FT-002-W1/TASK-029-T3-FT-002-W1-S-VERIFY-final-report-docs-01.md) · [Команды и времена](../../.tasks/TASK-029-T3-FT-002-W1/verify-029-commands.tsv) · [Наблюдения без секретов](../../.tasks/TASK-029-T3-FT-002-W1/verify-029-observations.log)
- Общий `mb-doctor --strict` вернул выход 1 из-за отсутствия связанного доказательства приёмки в соседней TASK-028. Проверка не сообщила ошибок по TASK-029. [Журнал](../../.tasks/TASK-029-T3-FT-002-W1/verify-029-observations.log)

VERDICT: PASS

Рекомендуемый следующий шаг для владельца — `/red-verify TASK-029-T3-FT-002-W1` для отдельной семантической проверки.
