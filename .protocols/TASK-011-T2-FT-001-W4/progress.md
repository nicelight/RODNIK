# Progress — TASK-011-T2-FT-001-W4

## Current status
- state: verifying
- last update: 2026-12-29

## What was done
В frontend/src/tree/FamilyTree.vue выбор, раскрытие по ID и прокрутка с фокусом. В visibleFamily.ts выделение открытого фрагмента и отсечение по окну с запасом 160 CSS px, включая проходящие через него кривые. frontend/tree-navigation.spec.ts проверяет переходы. Дополнительно в том же срезе familyLayout.ts использует существующий обход для соседей и двух первых шагов, сохраняет ручные позиции и границы кривых. visibleFamily.test.ts проверяет проекцию. frontend/src/stage.ts содержит переводы, frontend/package.json запускает новый сценарий в test:tree. Карточка и протокол только этой задачи. Hard write_boundary не задан, запреты соблюдены. AD-002, GET дерева и схема не менялись, запись геометрии отсутствует.

## Commands run (with results)
Из корня после `source /tmp/rodnik-tools.AuyyRwy2/env`, a — абсолютный путь .tasks/TASK-011-T2-FT-001-W4. `npm --prefix frontend run build:stage` до и после — успешно (baseline-build.log, build.log). Промежуточный запуск из frontend `./node_modules/.bin/playwright test tree-navigation.spec.ts tree-layout.spec.ts --reporter=list --output="$a/check"` (check.log) выявил обрезку подписей и смещение центра на полпикселя, исправлены ширина и отступы. `git diff --check -- frontend/package.json frontend/src/stage.ts` без ошибок.

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-015
- RED command/probe: из frontend `./node_modules/.bin/playwright test tree-navigation.spec.ts --reporter=list --output="$a/red"`.
- RED observation and evidence: [red.log](../../.tasks/TASK-011-T2-FT-001-W4/red.log) на 393 и 1440 px после выбора Лолы нет перехода к Али, 2/2 не пройдены.
- GREEN command/probe: `npm --prefix frontend run test:tree -- --output="$a/green"`.
- GREEN observation and evidence: [green.log](../../.tasks/TASK-011-T2-FT-001-W4/green.log), [снимки](../../.tasks/TASK-011-T2-FT-001-W4/green). Vitest 5/5, Playwright 5/5. В обоих профилях Лола → Али → Лола → Вера, раскрытие только к Юсуфу, возврат от него к Али. Портрет и имя видны полностью без фотографий, фокус на выбранном, нажатия от 44 px. Саида сохранила смещение X и Y (49,287) на Pixel 5 и (70,362) при 1440 px. Vitest задаёт ручные координаты (213,312), (-100,540), подтверждает их сохранность, идентичность соседних узлов и кривых, наличие пересекающей экран связи с обоими концами вдали.
- claim-equivalent probe changes and rationale: браузерный сценарий не менялся, добавлены чистые расчёты Vitest.
- skipped probes or gaps (if any): реальные устройства отложены. В браузере проверена неизменность позиций при навигации, ручные позиции заданы в Vitest, сам жест переноса вне задачи. Вымышленные данные, перехват всех запросов, отдельные закрытые контексты, без БД и сети.

## Next step
/verify TASK-011-T2-FT-001-W4

## Claim-linked RED / GREEN (T2/T3) — попытка 2
- attempt: 2
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-015 и #производительность-интерфейса (раскрытие)
- RED command/probe: после разрешения повтора из корня `source /tmp/rodnik-tools.AuyyRwy2/env`, `a="$PWD/.tasks/TASK-011-T2-FT-001-W4"`, `node "$a/verify-layout.cjs"` на сборке проверки 1.
- RED observation and evidence: [retry-red.log](../../.tasks/TASK-011-T2-FT-001-W4/retry-red.log) подтверждает FAIL из verification.md. При появлении подписи высотой 36/48 px один полный пересчёт и 6 из 6 кривых, включая скрытую. Первоначальный RED навигации сохранён выше.
- GREEN command/probe: `npm --prefix frontend run build:stage`, `npm --prefix frontend run test:tree -- --output="$a/retry/tree"`, `node "$a/retry/layout.cjs"`, `node "$a/retry/depth.cjs"`, `git diff --check -- frontend`.
- GREEN observation and evidence: [build.log](../../.tasks/TASK-011-T2-FT-001-W4/retry/build.log) сборка успешна, [tree.log](../../.tasks/TASK-011-T2-FT-001-W4/retry/tree.log) Vitest 6/6 и Playwright 5/5. [layout.log](../../.tasks/TASK-011-T2-FT-001-W4/retry/layout.log) на 393 и 1440 px начальные вызовы раскладки/кривых 1/6, при раскрытии Евы и Евгении Мироновой на последнем уровне 0/0, фокус на Вере, Исмаил скрыт. [depth.log](../../.tasks/TASK-011-T2-FT-001-W4/retry/depth.log) на обеих ширинах по шесть раскрытий и возврат к Али, сохранены обычные и заданные вручную (145,336) координаты Саиды после ухода за край, фокус, видимость, зоны нажатия. Только один GET дерева, без ошибок. diff --check чист.
- claim-equivalent probe changes and rationale: в [layout.cjs](../../.tasks/TASK-011-T2-FT-001-W4/retry/layout.cjs) обновлён поиск выделенной функции кривой. При отсутствии вызовов старый поиск только в интервале раскрытия не идентифицировал функции. Теперь CDP Profiler сначала фиксирует их адреса и проверяет исходное число вызовов, затем измеряет приращение до третьего кадра той же операции. В [depth.cjs](../../.tasks/TASK-011-T2-FT-001-W4/retry/depth.cjs) обновлён локатор Map в тестовом ответе из-за удаления labelHeights из аргументов базовой раскладки.
- skipped probes or gaps (if any): физические устройства отложены. Локальный Chromium, отдельные контексты, те же вымышленные данные.

### Изменения попытки 2
В frontend/src/tree/FamilyTree.vue измерения передаются в видимый фрагмент отдельно от базовой раскладки. В familyLayout.ts общая функция кривой и признак ручной позиции. visibleFamily.ts обходит открытые узлы, учитывает отступы под высокими подписями и переиспользует неизменившиеся узлы и линии. При смещении нижнего ряда пересчитываются только открытые кривые с изменившимся концом. visibleFamily.test.ts проверяет отсутствие сдвига в последнем ряду, пересчёт одной линии при раскрытии нижнего узла и её сохранение при открытии соседней ветви. Остальные изменения — протокол и доказательства. Границы и T2 прежние, in_progress.

## Next step
/verify TASK-011-T2-FT-001-W4
