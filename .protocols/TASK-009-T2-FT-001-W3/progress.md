# progress — TASK-009-T2-FT-001-W3

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-008, REQ-040
- RED command/probe: npm --prefix frontend run build:stage, из frontend ./node_modules/.bin/playwright test tree-layout.spec.ts --reporter=list --output="$a/baseline" (a — абсолютный путь .tasks/TASK-009-T2-FT-001-W3).
- RED observation and evidence: red.log и baseline.log, исходная сборка успешна, Playwright exit 1. Али, Елена, Умар вместо восьмерых, нет ребёнка и бабушки, пары и доступного выбора. У Зуҳро только она сама. После первой ошибки добавлена soft-проверка состава для повторения всех замеров без прерывания.
- GREEN command/probe: из корня после `source /tmp/rodnik-tools.AuyyRwy2/env` выполнены `npm --prefix frontend run build:stage`, `npm --prefix frontend run test:tree -- --output="$a/green"`.
- GREEN observation and evidence: [build.log](../../.tasks/TASK-009-T2-FT-001-W3/build.log), [green.log](../../.tasks/TASK-009-T2-FT-001-W3/green.log) и [снимки](../../.tasks/TASK-009-T2-FT-001-W3/green/). Vitest 2/2, Playwright 1/1. По Y в CSS px ребёнок 136,3 → пара 258,3 → родители 380,3 → бабушка 502,3. Али x=196,5 → пара x=174,80 и 218,19 → Али x=196,5. Скрытие второй жены в расчёте оставило Али одного в центре. При смене владельца Зуҳро слева и Али справа. На 1440×900 оба диаметра 100, x=689 и 751, шаг 62. Оба портрета доступны для касания в 4 px по сторонам шва и отдельно с клавиатуры.
- claim-equivalent probe changes and rationale: те же снимки и способ измерения. На GREEN усилены проверки числа видимых имён и доступности кнопки, мягкая проверка заменена на обязательную с остановкой, вместо касаний в центре портретов проверены обе половины пересечения.
- skipped probes or gaps (if any): физический телефон недоступен. Ниже фактический замер. Сворачивание проверено на входе раскладки в Vitest, управление ветвями в UI принадлежит TASK-011.

## Холодное открытие, docs/Front-optimisation.md §6

Ubuntu 26.04.1, i7-10750H, Node 22.22.1, headless Chromium 151.0.7922.34 Playwright Pixel 5 (393×727 CSS px, DPR 2,75, isMobile, touch). Доступных телефонов нет, в /sys/bus/usb/devices/*/product только камера, приёмник и хост-контроллеры, adb не запущен. Эмуляция не устанавливает фактические задержки смартфона.

Каждый раз новый контекст с закрытием в finally, без кеша, stage production build, локальная выдача файлов и фиктивного GET через route.fulfill без реальной сети и без CPU throttling. До первого кадра после обнаружения заголовков и проверки доступности кнопки (две последовательные requestAnimationFrame, от navigation start). Это оценка возможности выбора. Само переключение проверено отдельными касаниями. Сценарий одного действующего брака, 8 человек без фотографий, index 1, run 1–3.

| Сборка | Время, мс | Видны | Выбор | Изображения за открытие |
|---|---|---|---|---|
| [До](../../.tasks/TASK-009-T2-FT-001-W3/baseline.log) | 84,1 / 84,9 / 89,1 | 3 из 8 | отсутствовал | 378114 байт фона |
| [После](../../.tasks/TASK-009-T2-FT-001-W3/green.log) | 99,2 / 97,9 / 99,7 | 8 из 8 | доступен | 378114 байт фона |

Медиана выросла на 14,3 мс при увеличении числа отображённых людей с 3 до 8. Числового порога в критерии нет. Замер первого открытия с нулём супругов после запуска браузера отдельно дал 215,1 → 226,3 мс.

## Изменения и проверки
- frontend/src/tree/familyLayout.ts и familyLayout.test.ts, FamilyTree.vue, frontend/tree-layout.spec.ts, frontend/package.json. Дополнительно frontend/package-lock.json для Vitest, frontend/src/stage.ts для i18next, frontend/src/StageShell.vue для компактной шапки и градиента при отображении дерева. Использованы оба существующих фона, IBM Plex Sans и параметры эскиза. Ключ personId, выделение у экрана, координаты и связи рассчитаны из доступного GET без записи. Границы модулей и API не изменены.
- Карточка ready → in_progress перед RED, протокол и артефакты задачи. Hard write_boundary не задан, forbidden_scope не затронут. T2 сохранён.
- В frontend `npm install --save-dev vitest --ignore-scripts --no-audit --no-fund --fetch-retries=1` установил Vitest 5.1.2. Предупреждение существующего @redocly/openapi-core о npm 9.2.0 при требовании ≥9.5.0. Сборка и тесты успешны.
- После финальной сборки в frontend `./node_modules/.bin/playwright test first-parent.spec.ts start-tree.spec.ts --reporter=list --workers=1` — 2/2 [regression.log](../../.tasks/TASK-009-T2-FT-001-W3/regression.log), временные кластеры, локальная имитация входа. git diff --check прошёл.

## Claim-linked RED / GREEN (T2/T3) — повтор 1/2
- attempt: 2
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-008, REQ-040, .memory-bank/guides/design.md#сдвоенная-аватарка
- RED command/probe: исходный RED попытки 1 выше. Основание повтора — [FAIL](verification.md), [verify-names.log](../../.tasks/TASK-009-T2-FT-001-W3/verify-names.log). GREEN первой попытки supporting-only.
- RED observation and evidence: в начальной раскладке длинные подписи пересекаются друг с другом на 393×727 и 1440×900, а на широком экране фамилии перекрыты портретами родителей.
- GREEN command/probe: с тем же окружением и a из корня `npm --prefix frontend run build:stage`, `npm --prefix frontend run test:tree -- --output="$a/retry-green"`, `node "$a/retry-names/verify-names.cjs"` (точная копия исходной пробы через cp и cmp для сохранения снимков FAIL), в frontend `./node_modules/.bin/playwright test first-parent.spec.ts start-tree.spec.ts --reporter=list --workers=1`.
- GREEN observation and evidence: [сборка](../../.tasks/TASK-009-T2-FT-001-W3/retry-build.log) успешна, [Vitest 3/3, Playwright 3/3](../../.tasks/TASK-009-T2-FT-001-W3/retry-green.log), [регрессии 2/2](../../.tasks/TASK-009-T2-FT-001-W3/retry-regression.log), git diff --check чисто. Пересечений с подписями и портретами нет. [Координаты строк](../../.tasks/TASK-009-T2-FT-001-W3/retry-names/results.log), [393×727](../../.tasks/TASK-009-T2-FT-001-W3/retry-names/verify-labels-393.png), [1440×900](../../.tasks/TASK-009-T2-FT-001-W3/retry-names/verify-labels-1440.png). Али → пара → Али, фильтр не меняет центр, у Зуҳро пара, итоговые x=689 и 751 при диаметре 100. Весь исходный набор наблюдений сохранён.
- claim-equivalent probe changes and rationale: в frontend/tree-layout.spec.ts добавлены проверки прямоугольников отдельных строк против чужих заголовков и всех кнопок на двух ширинах с проверкой полноты написания. До исправления `./node_modules/.bin/playwright test tree-layout.spec.ts -g читаются --reporter=list --output="$a/retry-red"` в frontend дал 2/2 [ошибки](../../.tasks/TASK-009-T2-FT-001-W3/retry-red.log). В frontend/src/tree/familyLayout.test.ts дополнительно проверен сдвиг нижних поколений и связей при высоте подписи 120 px.
- skipped probes or gaps (if any): физического телефона нет. Повтор на той же Ubuntu 26.04.1 с headless Chromium 151.0.7922.34, Pixel 5 393×727, DPR 2,75, touch, без замедления CPU, локальная production-сборка stage, новые контексты с пустым кешем и теми же восемью людьми. Для одной пары 105,1 / 102,0 / 103,9 мс до кадра после появления имён с доступной кнопкой (медиана 103,9 мс против 99,2 в попытке 1 и 84,9 до реализации при трёх именах без выбора). 8 из 8, 378114 байт фона, фотографий нет. Без браков первое открытие 229,5 мс. Порога нет.

### Изменения попытки 2
В frontend/src/tree/FamilyTree.vue ResizeObserver передаёт фактическую высоту перенесённых подписей по personId. В frontend/src/tree/familyLayout.ts ширина колонок ограничена доступным местом, для пары оставлено по отдельной колонке при неизменном перекрытии кругов. Максимальная высота текста в поколении влияет на Y всех нижних рядов и связи. Прочие изменения — два тестовых файла выше и протокол с артефактами. Статус in_progress, T2 и границы без изменений, данные семьи не изменяются.
