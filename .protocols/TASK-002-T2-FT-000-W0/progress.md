# Ход TASK-002-T2-FT-000-W0

## Claim-linked RED / GREEN

Попытка 1, [REQ-000 · Чтение на экране](../../.memory-bank/requirements.md#чтение-на-экране). Preflight → ready → протокол → in_progress до первой пробы. База для smoke предоставлена завершённой TASK-001.

**RED**. До реализации клиента добавлены только тест, команды npm, его зависимости и исключения Git. Из корня выполнены `go -C backend build -o rodnik ./cmd/rodnik` (0) и `npm --prefix frontend run test:smoke` (1). Chromium открыл Go на порту 43481. Получил «404 page not found» вместо формы, ввод и сохранение с экрана недоступны. Сервер остановлен SIGTERM, testpostgres вышел с кодом 0, каталог /tmp/rodnik-426960306 удалён. [Вывод Playwright и снимок доступности страницы](../../.tasks/TASK-002-T2-FT-000-W0/playwright-red.log).

## Реализация

В новом frontend/ добавлены `.gitignore`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/record-check.ts`, `src/RecordCheck.vue`, `src/record-api.d.ts` и `record-smoke.spec.ts`. Vue 3 Composition API, строгая проверка vue-tsc, сборка Vite. Fetch обращается к публичным тестовым операциям Go на том же origin с типами openapi-typescript. У клиента нет хранилища, прямого доступа к PostgreSQL или предметных модулей. Условия запуска, Go, схема и изоляция без изменений. Работы вне frontend/ ограничены переходами карточки, протоколом и доказательствами.

## Результаты попытки 1

Команды из корня после `source /tmp/rodnik-tools.AuyyRwy2/env`. Node 22.22.1, npm 9.2.0, Chromium Playwright 1.62.1. При установке в frontend/ командой `npm install --cache /tmp/rodnik-smoke-npm-cache --no-audit --no-fund` npm сообщил о требовании npm ≥9.5.0 у вложенного @redocly/openapi-core и deprecated uri-js-replace 1.0.4. Обе зависимости относятся к генератору. Ошибок генерации, сборки и выполнения не было.

- `npm --prefix frontend run generate:api` (0) создала типы из backend/rodnik.openapi.yaml.
- `npm --prefix frontend run build` (0) проверила типы и создала frontend/dist.
- `go -C backend build -o rodnik ./cmd/rodnik` (0).
- **GREEN** по тому же [чтению на экране](../../.memory-bank/requirements.md#чтение-на-экране), `npm --prefix frontend run test:smoke` (0), [отчёт Playwright](../../.tasks/TASK-002-T2-FT-000-W0/playwright-green.log). POST 201 на 33375, закрытие контекста и остановка Go, новый процесс на 42877 с тем же /tmp/rodnik-1524732048, новый контекст 360×740 с вводом только ID, GET 200. Видимые пары точно совпали друг с другом, с JSON ответами и с введённой строкой. Оба процесса Go завершены SIGTERM по очереди. После EOF testpostgres завершился с кодом 0, отсутствие каталога подтверждено.

После RED ограничено ожидание действий страницы до 5 секунд и добавлена проверка ошибки при чтении отсутствующей записи после сверки пары. Подтверждены видимая ошибка и исчезновение предыдущего результата. Сценарий чтения и сравнения не ослаблялся. Пропусков и открытых вопросов в пределах задачи нет. Независимое подтверждение ожидается, эти результаты только для справки.
