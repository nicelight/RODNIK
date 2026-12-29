# Ход TASK-024-T3-FT-001-W2

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- skipped probes or gaps (if any): нет
- accepted claim locator(s): FT-001-AC-018 / REQ-044
- accepted not-applicable reason and alternative proof: не применимо, получен RED
- RED command/probe: `go -C backend test -count=1 -v ./access -run '^TestHeartbeatFT001AC018$'`, после `npm --prefix frontend run build:stage` из frontend `./node_modules/.bin/playwright test presence-heartbeat.spec.ts --reporter=list`.
- RED observation and evidence: на действующем сеансе POST дал 404 вместо 204, после регистрации и открытия второй вкладки не было ни одной отправки. [Go](../../.tasks/TASK-024-T3-FT-001-W2/red-go.log), [Playwright](../../.tasks/TASK-024-T3-FT-001-W2/red-web.log).
- GREEN command/probe: та же команда Go, браузерный сценарий в `npm --prefix frontend run test:smoke`.
- GREEN observation and evidence: [Сеть](../../.tasks/TASK-024-T3-FT-001-W2/smoke.log) показывает 204 в обеих вкладках на 0/300/600 с даже после перехода к карточке, седьмой POST сразу при перезагрузке второй вкладки и ни одного дополнительно на 900 с после выхода (обе проверки сеанса 401). [SQL и Go](../../.tasks/TASK-024-T3-FT-001-W2/green-go.log) показывают один UPDATE по ID через session_hash за POST без общего подсчёта. Два сеанса одного аккаунта, подмена ID и времени, более старая запись после новой. У владельца 17:30 → 17:35, у второго пользователя NULL. Без X-Rodnik 403, без сеанса, со служебным, отозванным и истёкшим в исходный срок 401. Метка осталась 17:35 после отказов, повторного Goose и чтения в новом процессе Go через pgx/sqlc. Миграция с v3 с двумя аккаунтами, с нуля в браузерной проверке.
- claim-equivalent probe changes and rationale: исходный POST сохранён, добавлены трасса SQL, проверки отказов и перезапуска. Промежуточный запуск Playwright после семи POST превысил 90 с. При остановленных часах выход теперь через dispatchEvent на той же кнопке, вместо ожидания networkidle запросы состояния обеих сессий и явная проверка 401. Отдельный повтор с --output=/tmp/heartbeat-check-024 и финальный smoke прошли.
- T3 isolation/cleanup/permission evidence: testpostgres.WithCluster и Open проверяют отдельный Unix-сокет и data_directory, fast stop и очистка. Синтетические данные, Telegram подменён, только локальный HTTPS. После тайм-аута проверены журнал fast shutdown и отсутствие postmaster.pid, оставшийся каталог только этого экземпляра удалён [cleanup.log](../../.tasks/TASK-024-T3-FT-001-W2/cleanup.log). В успешном тесте проверено отсутствие каталога.

## Изменения
- backend/access/{record_heartbeat.go,record_heartbeat.sql,record_heartbeat.sql.go,record_heartbeat_test.go,access_http.gen.go}, backend/{migrations/00004_last_heartbeat.sql,sqlc.yaml,rodnik.openapi.yaml}. «Доступ» ведёт операцию и владеет записью. Генерация маршрута в уже подключённом Register, cmd/rodnik не требует правок. Запрос sqlc и сгенерированные файлы нужны для принятого контракта. Сеанс блокируется FOR SHARE на время обновления, greatest исключает сдвиг назад. Нет новых межмодульных рёбер, продления сеанса, истории или статистики.
- frontend/{src/access/presenceHeartbeat.ts,src/access/TelegramSignIn.vue,src/record-api.d.ts,presence-heartbeat.spec.ts,package.json}. В компоненте подключён жизненный цикл сеанса, при выходе остановка в соседних вкладках через BroadcastChannel. Служебный маршрут не монтирует компонент. В package.json тест включён в smoke.
- Также карточка, протокол и артефакты текущей задачи. write_boundary не задана, forbidden_scope не затронут. Спецификации, пути и план актуальны.

## Commands run (with results)
Из корня после `source /tmp/rodnik-tools.AuyyRwy2/env`. Все четыре команды карточки и git diff --check успешны, [gates.log](../../.tasks/TASK-024-T3-FT-001-W2/gates.log).
- `go -C backend generate ./...`
- `npm --prefix frontend run generate:api`
- `go -C backend test -count=1 ./...`
- `npm --prefix frontend run build:stage`
- `npm --prefix frontend run test:smoke` — 5/5. Предупреждения TLS относятся к локальному httptest с временным сертификатом.

Следующий шаг — /verify TASK-024-T3-FT-001-W2.
