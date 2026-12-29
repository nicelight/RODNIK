# Handoff

Реализация TASK-028 готова локально. Владелец разрешил разработку с отложенными интеграционными прогонами, не меняя harness. Статус in_progress, завершение принадлежит оркестратору. Test commit: 14dfb43bacbc1855fc4ac92c368e40f96fd338ab. Implementation commit: последний коммит изменения backend/access/telegram_sign_in.go (SHA передан оркестратору вместе с handoff). Не было push.

На машине с рабочими Unix-domain sockets под обычным пользователем, Go 1.24+, PostgreSQL initdb/pg_ctl в PATH, sqlc 1.30.0, Node/npm и Playwright Chromium:
1. Для RED создать отдельный чистый worktree: git worktree add --detach <red-dir> 14dfb43bacbc1855fc4ac92c368e40f96fd338ab. В его корне npm --prefix frontend ci; npm --prefix frontend run build:stage; go -C backend test -count=1 -run '^TestTelegramSite$' -v ./access; (cd frontend && npx playwright test telegram-sign-in.spec.ts --reporter=list). Ожидается failure именно на изменении возраста (создание аккаунта без поля либо отсутствует обязательная checkbox), а не инфраструктуре. Записать фактический результат.
2. Для GREEN создать отдельный worktree на implementation commit, повторить те же команды, затем: go -C backend generate ./...; npm --prefix frontend run generate:api; go -C backend test -count=1 ./...; npm --prefix frontend run build:stage; npm --prefix frontend run test:smoke. Убедиться, что оба размера окна проходят, counts 0/0/0 после валидных попыток без age, 1/1/1 с отметкой, 1/1/2 при повторном входе после restart; отказ не раскрывает cookie/токены.
3. Передать evidence независимым /verify TASK-028-T3-FT-002-W1 и /red-verify TASK-028-T3-FT-002-W1. Остаточный риск — не доказаны реальная DB atomicity, мобильная/широкая UI и полный regression.

Не менять harness PostgreSQL, архитектуру, реальную БД и не запускать внешние реальные сервисы.
