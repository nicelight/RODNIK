# TASK-039 · Прогресс

Код и подготовленные тесты зафиксированы в локальной ревизии `ccdb6683b8455a5e27320ab5625991a2eceaa672`, дерево `e65a693ab03bf37496e18818028baa6c962b6b74`. Статус planned открыт.

- Миграция 00014 добавляет роль additionalBiological; запись сохраняет certainty независимо от роли. Серверный лимит двух дополнительных родителей проверяется в обеих операциях записи (создание карточки со связью и связывание готовых карточек); третья новая связь — 409 additional_parent_limit. Пол родителей не образует отдельной квоты.
- Ближайшие роли учитывают основные связи для siblings/grandparents/grandchildren. Дополнительная биологическая связь остаётся прямой в обе стороны, не становится транзитной линией. Существующие invitation roles и проверка прав по поколению скорректированы без изменения членства и приватности.
- Vue выводит локализованные extended roles и отдельную прямую линию. Обычная terminal-only биологическая карточка не позволяет продолжить ветвь; самостоятельное открытие человека через поиск отделено от обхода дополнительной связи. Ручное отображение не удаляет исходных данных.
- Подготовлены `backend/cmd/rodnik/adoption_test.go`, `backend/tree/kinship/nearest_test.go`, `invitation_roles_test.go`, frontend browser и unit fixtures. По статическому review добавлены случаи двух дополнительных биологических матерей, симметричное создание ребёнка и исправление terminal-only UI. Запуска тестов не было.

Typecheck, backend compilation и diff в проверках исполнителей EXIT=0. Независимый итоговый повтор генерации/сборок FT-003 завершён: Go/sqlc и API generation, Go build, stage и production Vue builds, полный diff check и отсутствие backend/frontend tracked изменений после последней кодовой ревизии — EXIT=0. Проверенный checkout чистый. [Точные команды и версии](../FT-003/final-handoff.md).

## Попытка 1 · FT-003-AC-003

- accepted claim locator(s): [FT-003-AC-003](../../.memory-bank/features/FT-003-family-relationships.md#ft-003-ac-003).
- RED observation and evidence: на первом снимке `91c9a3b4` Go-тест упал на ожидании пяти ролей. API вернул шесть, включая подтверждённую сестру по общему основному родителю. Исторический RED продукта отменён владельцем и не выполнялся. [Первый прогон](../../.tasks/FT-003/final-local-checks/go-results.log)
- GREEN observation and evidence: после исправления ожидания на `19f23ec` целевой тест AC-003 и полный Go/PostgreSQL прошли с кодом 0. Единый Chromium smoke прошёл 32/32, включая сценарий AC-003. [Итоговый прогон](../../.tasks/FT-003/final-local-checks/final/summary.md) · [Команды и коды](../../.tasks/FT-003/final-local-checks/final/commands.tsv)

[Общий прогон и повтор](../../.tasks/FT-003/final-local-checks/summary.md#диагностика-общего-кода-1) выявили пропуск в ожидании при обоих победителях гонки. Это не RED продукта. Исторический RED пропущен по решению владельца.

В `backend/cmd/rodnik/adoption_test.go` к ожидаемым ролям для girl добавлена `minor / sister / confirmed`. У обеих общий основной родитель adoptive, обе связи подтверждены, у minor указан женский пол. Длина и все шесть записей проверяются строго, поэтому bioSibling через дополнительную связь по-прежнему исключена. Фикстура, продуктовый код и harness без изменений. Вне теста обновлены только статус карточки и её протокол. Запреты карточки соблюдены.

- `go -C backend test -count=1 -run '^TestAdditionalBiologicalParentsFT003AC003$' ./cmd/rodnik` — GREEN, 0,727 с. Пройдены в том числе проверки после прежней точки отказа, включая обратную роль, приглашения, права на изменение minor и чтение после переподключения.
- `go -C backend test -overlay="$TMPDIR/overlay.json" -v -count=6 -run '^TestAdditionalBiologicalParentsFT003AC003$' ./cmd/rodnik` — 6/6 за 4,167 с. Временная копия adoption_test.go через Go overlay добавляла только `t.Log("winner", a.path)` перед `var second tree.ParentLink` после проверки HTTP 200/409. Пять побед /api/tree/links и одна /api/tree/cards. Порядок не задавался.
- `go -C backend test -p 1 -count=1 ./...` — EXIT=0, все шесть пакетов с тестами прошли, в том числе cmd/rodnik за 18,237 с. Go 1.25.5, PostgreSQL 18, штатные временные кластеры. При 357 МБ свободного места в /tmp пакеты выполнялись последовательно, гонка внутри теста сохранена. Первый путь к gofmt не был исполняемым, использован полный локальный Go из общего прогона. `gofmt -l backend/cmd/rodnik/adoption_test.go` и `git diff --check` без замечаний.
