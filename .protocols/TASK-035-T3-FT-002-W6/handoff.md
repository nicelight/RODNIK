# Передача
TASK-035 реализация и тесты готовы, planned не меняем. После TASK-035 нет новых продуктовых задач FT-002; итоговая проверка всего графа остаётся за оркестратором.
На машине с AF_UNIX, временным PostgreSQL и установленными инструментами:
```sh
go -C backend generate ./...
npm --prefix frontend ci
npm --prefix frontend run generate:api
go -C backend test -count=1 -run '^TestInvitationFeedbackFT002AC013$' ./access
go -C backend test -count=1 ./...
npm --prefix frontend run build:stage
(cd frontend && npx playwright install chromium && npx playwright test invitation-feedback.spec.ts --reporter=list)
npm --prefix frontend run test:smoke
```
Проверить миграцию с 10, сохранение точной пары, конфликт/одинаковый повтор, конкуренцию, незатронутые аккаунты и сеансы, доступ только служебному сеансу своего окружения, потерянный ответ, добровольное закрытие и 401 до/после входа. Все контакты — фикстуры, никаких реальных контактов/токенов в логах. Выполнить независимые /verify, /red-verify для всех открытых задач. Контракт изоляции не изменён, actual RED не получен. Не считать задачи закрытыми до реальных доказательств.

## Вход `/exe` · попытка 1

`/exe TASK-035-T3-FT-002-W6` принял готовую ручную реализацию по прежней передаче и решению владельца. Статус переведён `ready → in_progress`. Изменения этапа ограничены карточкой и протоколом. Передано в `/verify TASK-035-T3-FT-002-W6` со [сводкой итогового прогона](../../.tasks/FT-002/final-local-checks/final/summary.md#результаты-для-следующей-проверки-task-035) и [фактами независимого целевого Chromium](../TASK-031-T3-FT-002-W2/verification.md#наблюдения-для-следующих-карточек).
