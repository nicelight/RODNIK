# verification — TASK-023-T3-FT-001-W2

## What was verified
[FT-001-AC-017](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-017), REQ-043. Из [карточки](../../.memory-bank/tasks/TASK-023-T3-FT-001-W2.task.json) проверены служебная форма, проверка сеанса и выход. Счётчики, списки, маячки и управление пользователями сюда не входят. Индекс согласован, TASK-006 выполнена, план и backbone на ревизии 2. Проверка под /autopilot.

## Verification basis

Применены прямые ссылки карточки на PRD, архитектуру сайта и сохранённое оформление, AD-001/007/010, границы модулей, HTTP API, правила доступа, хранения, изоляции PostgreSQL и настройки stage. HTTP передаёт данные, cmd/rodnik подключает настройки, «Доступ» проверяет пару и сеанс, изменяет свои таблицы через sqlc. Новых межмодульных вызовов нет. Существующий путь [Дерево → Доступ](../../.memory-bank/contracts/boundary-map.md#dependency-graph) по [полномочиям на действие](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие) сохраняется. В Vue использованы типы OpenAPI, Fetch, Vue Router, i18next и оформление StageShell. Дат и чисел для форматирования на форме нет.

## Executor claim path

[Handoff](handoff.md), [attempt 1](progress.md). Для AC-017 запрос с действительной парой до изменения вернул [404](../../.tasks/TASK-023-T3-FT-001-W2/red.log), после реализации [204](../../.tasks/TASK-023-T3-FT-001-W2/green.log) в том же TestAdminFT001AC017. Матрица отказов дополняет исходную проверку.

## Reused execute evidence

Нет. Все обязательные проверки запущены заново для независимой оценки T3.

## Repeated checks

После `source /tmp/rodnik-tools.AuyyRwy2/env` использована временная копия backend, frontend и docs/design без .env. Генерация Go с локальным кешем, npm offline. [Результаты команд и протокол API](../../.tasks/TASK-023-T3-FT-001-W2/verify-gates.log).

- [x] `go -C backend generate ./...`, `npm --prefix frontend run generate:api`. Сравнение backend и frontend/src с исходными файлами показало идентичные результаты генерации.
- [x] `go -C backend test -count=1 ./...`, `npm --prefix frontend run build:stage` с vue-tsc прошли.
- [x] `go -C backend test -count=1 -v ./cmd/rodnik -run '^TestAdminFT001AC017$'`. Два одноразовых кластера, один вымышленный логин, разные пароли. Оба входа 204. Чужие пароли и cookie в обе стороны, отсутствие пары в настройках, неверный логин или пароль, анонимный, просроченный и отозванный сеансы дают 401. Подмена роли с обычным сеансом даёт 403, неверное тело 400. Повторный вход оставляет старый ключ недействительным. Служебный ключ не читает дерево. Количество аккаунтов 2 и 0, членств и привязок по 0. Проверены миграции с нуля, с версии 2 и повторно.
- [x] В frontend выполнен `./node_modules/.bin/playwright test admin-sign-in.spec.ts --reporter=list`. Chromium, локальный Go на https://127.0.0.1 со случайными портами и тестовым сертификатом. 360×740 и 1440×900. Прямая ссылка /admin, неверная пара, вход, обновление, перезапуск Go с сохранённой БД, выход и повторное обновление работают. [Все четыре smoke-теста](../../.tasks/TASK-023-T3-FT-001-W2/verify-smoke.log) прошли после `go -C backend build -buildvcs=false -o rodnik ./cmd/rodnik`, `npm --prefix frontend run build`, `npm --prefix frontend run test:smoke`. Для временной копии без Git отключена запись версии VCS в тестовый бинарник.
- [x] В рабочем каталоге `python3 .tasks/TASK-023-T3-FT-001-W2/check_environment.py` с отдельной синтетической .env подтвердил [исключение из Git и сборки, изоляцию настроек stage](../../.tasks/TASK-023-T3-FT-001-W2/verify-environment.log). Проверены пути COPY в deploy/Dockerfile, состав контекста deploy/stage.sh, передача настроек в Compose и `bash -n deploy/stage-release.sh`. Дополнительные файлы из progress обслуживают эти же операции и проверки. Выкладки и обращений к внешним службам не было.

## New targeted probes

[Независимая проверка AC-017](../../.tasks/TASK-023-T3-FT-001-W2/verify_admin_test.go) и [результат](../../.tasks/TASK-023-T3-FT-001-W2/verify-admin.log). Повтор из корня с тем же окружением инструментов

```bash
out="$PWD/.tasks/TASK-023-T3-FT-001-W2"
overlay=$(mktemp)
printf '{"Replace":{"%s/backend/cmd/rodnik/verify_admin_test.go":"%s/verify_admin_test.go"}}\n' "$PWD" "$out" > "$overlay"
go -C backend test -overlay="$overlay" -count=1 -v ./cmd/rodnik -run '^TestVerifyAdminIsolation$'
unlink "$overlay"
```

В версии 2 создано дерево от лица участника. После миграции 3, попыток входа, повторной миграции и выхода совпали данные аккаунтов, их метки, сеансы, членство, привязка, карточка и ответ GET дерева. В предварительной пробе сравнивались разные форматы POST и GET. Исправлено сравнение на GET до и после, повтор выполнен на свежей БД.

Участнику отказано, без X-Rodnik и с неверным заголовком вход закрыт. Отказы оставили 0 служебных сеансов. При успехе выданы две разные постоянные cookie с требуемыми атрибутами. Одна метка не даёт доступа, служебному ключу отказано в записи дерева. При отключении настроек GET закрыт даже с выданным ключом. Выход без заголовка не отозвал сеанс. Корректный выход убрал только cookie сеанса и отозвал единственную запись со сроком три месяца. Повторный GET дал 401. testpostgres.WithCluster и Open используют отдельные сокеты с проверкой data_directory, остановку и удаление через defer. Удаление подтверждено и при штатном исходе, и в тесте изоляции при ошибке. Пропусков нет.

## Verdict
VERDICT: PASS

## Handoff
Следующий шаг под управлением scheduler — /red-verify TASK-023-T3-FT-001-W2. Статус оставлен in_progress.
