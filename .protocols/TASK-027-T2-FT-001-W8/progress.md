# progress — TASK-027-T2-FT-001-W8
## До изменения
Исходный сценарий скопирован без изменения. red/group-search.log и снимки показали на обоих профилях AC-011 без запаса вертикальной прокрутки, AC-016 и AC-015 с видимостью 0, cleaned true.

## Изменения и команды
2026-12-29, попытка 1, in_progress. Доказательства ниже относительно [.tasks/TASK-027-T2-FT-001-W8](../../.tasks/TASK-027-T2-FT-001-W8/). После source /tmp/rodnik-tools.AuyyRwy2/env из корня, A — абсолютный путь к этому каталогу, D — отдельный mktemp -d. Выполнены:
- npm --prefix frontend run build:stage до правки и после, успешно (red/build.log, green/build.log).
- go -C backend test -c -o "$D/rodnik.test" ./cmd/rodnik и go -C backend test -c -o "$D/cluster.test" ./access успешно. Из frontend выполнены копии исходного сценария в red и green для раздельных логов и снимков search-pixel.png, search-wide.png. cmp подтвердил совпадение с .tasks/FT-001/group-search.cjs. Первый вариант исправления давал полную видимость, но расширение видимой области сдвигало центр на широком экране. После разделения высоты области и холста проба повторена. В green сохранены итоговые замеры.
- Из frontend node_modules/.bin/playwright test group-drag.spec.ts -g 'Группа за краем' --reporter=list. Первый запуск (green/edge-first.log) при немедленном касании «Готово» на Pixel 5 не снялось выделение. Восстановлено ожидание 2100 мс из исходного сценария для исключения двухсекундного возврата. Проверка снятия выделения сохранена. Итог [green/edge.log](../../.tasks/TASK-027-T2-FT-001-W8/green/edge.log), 1/1.
- npm --prefix frontend run test:tree успешно, [green/tree.log](../../.tasks/TASK-027-T2-FT-001-W8/green/tree.log), Vitest 15/15, Playwright 25/25. При возврате на Pixel 5 без уменьшения движения 125 отсчётов, медиана интервала 16,7 мс, максимум 17,3 мс, линии 1,8 px. Нагрузка на каждом кадре движения и возврата прежняя, уточняем границы только для перемещённых людей после успешного отпускания и при построении проекции. git diff --check frontend без замечаний.
- Локальная имитация stage с вымышленными семьями и одноразовыми логинами, изолированный Chromium и PostgreSQL. Контексты закрыты, удаление проверено в каждом запуске, включая промежуточный. Диагностика локального TLS в Playwright связана с тестовым сертификатом. Внешних обращений и изменений прав нет.

## Claim-linked RED / GREEN (T2/T3)

### FT-001-AC-011
- attempt: 1
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-011
- RED command/probe: из frontend node "$A/red/group-search.cjs" "$D"
- RED observation and evidence: После отпускания верх кнопки Малики ниже края на 71 px при 1440 × 900 и 51,8 px на Pixel 5. Прокрутка 496/496 и 393/393. [red/group-search.log](../../.tasks/TASK-027-T2-FT-001-W8/red/group-search.log)
- GREEN command/probe: из frontend node "$A/green/group-search.cjs" "$D" и из корня npm --prefix frontend run test:tree
- GREEN observation and evidence: Вниз доступно 219 и 167 px прокрутки (715/496 и 560/393), вверх 187 и 135 px. Оба портрета видны при прокрутке, ошибка конца линии 0 px, перемещение общее, сдвиг центра менее 1 px. [green/group-search.log](../../.tasks/TASK-027-T2-FT-001-W8/green/group-search.log), [green/edge.log](../../.tasks/TASK-027-T2-FT-001-W8/green/edge.log).
- claim-equivalent probe changes and rationale: исходная проба без изменений. Регрессия дополнительно проверяет верхний край и доступность кнопок.
- skipped probes or gaps (if any): физические устройства отложены по плану.

### FT-001-AC-016
- attempt: 1
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-016
- RED command/probe: из frontend node "$A/red/group-search.cjs" "$D"
- RED observation and evidence: В поиске Малика выбрана, visibleAfterSearch 0 в обоих профилях. [red/group-search.log](../../.tasks/TASK-027-T2-FT-001-W8/red/group-search.log)
- GREEN command/probe: из frontend node "$A/green/group-search.cjs" "$D" и из корня npm --prefix frontend run test:tree
- GREEN observation and evidence: visibleAfterSearch 1 в обоих профилях. Проверены имя в карточке, aria-pressed, видимость до клика и сам клик по Малике внизу, по Рано вверху. [green/group-search.log](../../.tasks/TASK-027-T2-FT-001-W8/green/group-search.log), [green/edge.log](../../.tasks/TASK-027-T2-FT-001-W8/green/edge.log).
- claim-equivalent probe changes and rationale: исходная проба без изменений. Регрессия дополнительно проверяет верхний край и доступность кнопок.
- skipped probes or gaps (if any): физические устройства отложены по плану.

### FT-001-AC-015
- attempt: 1
- applicability: applicable
- accepted claim locator(s): .memory-bank/features/FT-001-first-family-tree.md#FT-001-AC-015
- RED command/probe: из frontend node "$A/red/group-search.cjs" "$D"
- RED observation and evidence: После Рано → Малика visibleAfterNavigation 0 на каждом профиле. [red/group-search.log](../../.tasks/TASK-027-T2-FT-001-W8/red/group-search.log)
- GREEN command/probe: из frontend node "$A/green/group-search.cjs" "$D" и из корня npm --prefix frontend run test:tree
- GREEN observation and evidence: После Рано → Малика visibleAfterNavigation 1 на обоих профилях. Отдельные navigate показывают clicked true и точное совпадение координат относительно Нигины с moved. Проверено и обратное направление после переноса вверх. [green/group-search.log](../../.tasks/TASK-027-T2-FT-001-W8/green/group-search.log), [green/edge.log](../../.tasks/TASK-027-T2-FT-001-W8/green/edge.log).
- claim-equivalent probe changes and rationale: исходная проба без изменений. Регрессия дополнительно проверяет верхний край и доступность кнопок.
- skipped probes or gaps (if any): физические устройства отложены по плану.
