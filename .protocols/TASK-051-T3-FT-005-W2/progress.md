# Progress — TASK-051-T3-FT-005-W2

Current attempt 1; W1 implementation ready with formal dependency pending mandatory runtime gates, operator exception. Claim RED/ GREEN and actual checks pending. Backend/front-end parallel component implementation coordinated by orchestrator.

## Backend W2 — реализация и доказательства

- `00016_person_profile.sql`: исходный `birth_date` преобразуется в структурированный exact day; без разбора старых имён. JSONB profile_details хранит дополнительные скалярные поля, текущие name/variants/gender остаются в исходных столбцах. Старый журнал переносит оба фактических поля со всеми ID, ревизией, автором и временем в `card_change_history`, исторические записи не дублируются. Новая запись только по реально изменённым полям; JSON null отличается от пропуска.
- `tree/update_person_name.go`, `person_profile.go`, SQL и HTTP: одна блокировка карточки, факты прав по прежнему snapshot, одна ревизия, один атомарный журнал; новый клиент получает подтверждённые `revision`, `card`, `profile`, legacy ответ точно прежний `{revision}`. Calendar validation и вычисление известного возраста используют один helper модуля Access. Права, автор и ID из действующего сеанса; существующие пороги, связи и владение не изменены.
- В `backend/cmd/rodnik/profile_details_test.go` новый сценарий миграции на данных v15, история и два читателя, точность дат, пропуск/null/значение, no-op, stale revision, два параллельных PATCH, запрет известному ребёнку по прежней дате, смена даты и принятие приглашения, новая эксклюзивная привязка. Два управляемых порядка настоящих конкурентных HTTP операций используют одноразовый PostgreSQL card row lock и наблюдаемую блокировку SQL (`pg_stat_activity`) перед отпусканием, без тайминга выполнения как критерия. Старые тестовые SQL fixtures/history-проверки адаптированы под новую схему с сохранением критериев.
- `backend/access/accept_invitation_test.go`: календарная точность (день/месяц/год/около/диапазон/unknown), точный переход 14 лет, ошибочные календарные значения/границы. 

### Запущенные проверки backend (на общем checkout)

- `go generate` для дерева после OpenAPI config и `sqlc generate` — exit 0; W4 повторно сгенерировала общие Go/SQL/TS типы с этими контрактами.
- `go test ./... -run '^$'` — exit 0, компиляция всех пакетов до последней локальной правки validator; последующие `go test ./cmd/rodnik -run '^$'` — exit 0 после добавления всех W2 тестов.
- `go test . ./access ./tree/... -run 'TestModuleImportsFT001AC013|TestInvitationAcceptanceAge' -count=1` — exit 0 после исправления межмодульной границы. `go test ./tree/... -count=1` — exit 0 (ранее, перед исправлением boundary).
- `go test ./cmd/rodnik -run '^TestProfileDetailsFT005AC001AC003$' -count=1 -v` — exit 1 до миграции/HTTP: `pg_ctl: exit status 1: waiting for server to start.... stopped waiting; pg_ctl: could not start server`. То же ограничение одноразового кластера/Unix-сокета подтверждено предыдущими проверками среды. После добавления управляемых гонок только компиляция; runtime не запущен успешно. Не заявлять прохождение миграции, PostgreSQL/HTTP/race/ledger. Запустить локально на изолированном кластере именно этот тест и общий `go -C backend test -count=1 ./...`.
- RED фактического нового HTTP claim в PostgreSQL не доказан из-за отсутствия запуска кластера (нельзя считать setup failure за RED). Отдельный AGE unit GREEN наблюдался. Обязательная независимая верификация и оставшиеся frontend gates открыты.

### Перепроверка замечания итогового review о старых birth_date fixtures

В `adoption_test.go`, исторический fixture действительно выполняется сразу после `goose.UpTo(...,13)`; `birth_date` на этой версии ещё DATE. Присваивание JSONB до миграции было бы ошибкой. Оставлена корректная историческая запись; добавлено чтение фактического дня до миграции и сверка точного `{precision:'day',value:oldBirth}` непосредственно после полной миграции. Остальные date fixtures проверены с учётом стадии миграции. `go test ./cmd/rodnik -run '^$'` exit 0. Runtime доказательство PostgreSQL по-прежнему нужно выполнить локально; компиляция не считается его прохождением.
