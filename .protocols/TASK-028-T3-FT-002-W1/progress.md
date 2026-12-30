# Ход выполнения

- Старт с main 6c7978e, задача in_progress, attempt 1.
- Владелец изменения: Доступ; контракт ageConfirmed boolean true. Операция регистрации прежняя, без изменения таблиц.
- Go 1.25.5 и зависимости скачаны в локальную среду, npm ci завершён, исходная сборка stage завершилась успешно.
- Подготовлены prospective RED-пробы: backend/access/telegram_sign_in_test.go (валидная попытка, absent/false/wrong type, отсутствие аккаунтов и сессий), frontend/telegram-sign-in.spec.ts (обязательная пустая отметка, HTTP 400, состояние БД, повторный вход). Тестовый маршрут fake-registration-counts существует только в сборке тестового бинарника.
- Go test binary успешно скомпилирован. Команда запуска: PATH=/tmp/rodnik-tools/pg/bin:/tmp/rodnik-tools/go/bin:$PATH LD_LIBRARY_PATH=/tmp/rodnik-tools/pg/lib go -C backend test -count=1 -run '^TestTelegramSite$' -v ./access. Exit 1 на pg_ctl до выполнения утверждений; .tasks/TASK-028-T3-FT-002-W1/red-go.log. Это инфраструктурный сбой, **не RED доказательство**.
- PostgreSQL 17.12 установлен локально агентом инфраструктуры. initdb успешен, но ОС не разрешает AF_UNIX socket creation (EPERM), включая escalated запуск. Сетевые и файловые ограничения не обходились; изоляционный harness не изменён.
- Playwright CDN 403; локальный альтернативный Chromium 158 распакован в /tmp/chromium и сообщает версию; Playwright proof не запущен из-за невозможности старта обязательной БД.
- Production, OpenAPI и generated files не менялись. Все изменения в допустимой области, отсутствуют обращения к реальным аккаунтам, сервисам и рабочим БД.

## Продолжение по решению владельца

С разрешения владельца продолжена разработка с неполной интеграционной проверкой. Это не является доказательством RED/GREEN и не закрывает T3.
- Отдельный тестовый коммит 14dfb43bacbc1855fc4ac92c368e40f96fd338ab. Пробы исправлены: актуальный nonce захватывается через waitForResponse, отдельный прогон для каждого мобильного/широкого viewport, дополнены malformed/duplicate/unknown keys. RED от изменения поведения не получен.
- Реализовано ageConfirmed в OpenAPI, сгенерированных Go/TypeScript типах, строгом JSON register handler (отклоняет отсутствующие, повторные, лишние и неверно типизированные поля), и сервисном guard до verifier/DB. Отсутствие/false даёт 400. На UI русская отметка рядом с предупреждением и disabled кнопка до отметки; сброс для каждой новой попытки; повторный вход сохраняет прежний flow. Дата рождения не запрашивается, схема данных не изменена.
- Обновлены успешные регистрационные fixtures; TestRegistrationAgeHTTP подтверждает 400 для ошибочных запросов и правильную передачу true до service, в том числе порядок свойств; guard проверяется напрямую без DB. Тестовые SQL/Playwright probes остаются интеграционными.
- Go 1.25.5 восстановлен, sqlc 1.30.0 установлен локально. Full Go/sqlc generation, TS generation, Vue stage typecheck/build, компиляция всех пакетов с выборкой доступных non-PG тестов успешны. TestModuleImportsFT001AC013, TestRegistrationAgeHTTP и TestOlderOnSide PASS; список smoke suite содержит 16 тестов, в том числе обе версии TASK-028.
- Не запускались Go полный integration gate и smoke browser execution в силу ранее проверенного запрета AF_UNIX. Ни ручные проверки на реальной БД, ни выкладка, ни реальные Telegram-запросы не выполнялись. Независимые verdicts остаются обязательными.
