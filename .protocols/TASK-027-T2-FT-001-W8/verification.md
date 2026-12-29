# verification — TASK-027-T2-FT-001-W8

## Основание проверки

Попытка 1, FT-001 W8. В [карточке](../../.memory-bank/tasks/TASK-027-T2-FT-001-W8.task.json) проверяется сохранность ручной расстановки и доступность портретов после переноса за край. Текущий план и backbone согласованы, Planning Revision 2. TASK-021 и TASK-022 закрыты. Сверены [первичное наблюдение](../../.tasks/FT-001/FT-001-S-RED-VERIFY-final-report-docs-01.md), [передача исполнения](handoff.md), [критерии FT-001](../../.memory-bank/features/FT-001-first-family-tree.md#acceptance-criteria) и прямые ссылки карточки.

Изменения в [FamilyTree.vue](../../frontend/src/tree/FamilyTree.vue), [visibleFamily.ts](../../frontend/src/tree/visibleFamily.ts), [portraitDrag.ts](../../frontend/src/tree/portraitDrag.ts) и [регрессии](../../frontend/group-drag.spec.ts). По AD-002 экран хранит координаты по ID, единый расчёт границ нужен при отпускании и восстановлении проекции. Это объясняет отличие от подсказки familyLayout.ts. Пересчёт при отпускании затрагивает перемещаемых людей. Проверка столкновений, возврат, закрепление центра, отрисовка кривой, параметры оформления, алгоритм поиска, русские подписи, права, API и хранение данных не менялись. Новых межмодульных взаимодействий и оснований повысить T2 нет.

## Executor claim path

[Исполнение по трём AC](progress.md). Сценарии RED и GREEN совпадают с исходным по cmp. В [RED](../../.tasks/TASK-027-T2-FT-001-W8/red/group-search.log) запас прокрутки равен нулю, верх Малики ниже холста на 71 и 51,8 px. После поиска и отдельно после перехода доля видимой кнопки 0 на обоих экранах. В [GREEN](../../.tasks/TASK-027-T2-FT-001-W8/green/group-search.log) появился запас прокрутки, доля 1 в обоих переходах. [Регрессия исполнителя](../../.tasks/TASK-027-T2-FT-001-W8/green/edge.log) включает верхний край.

## Reused execute evidence

Результаты исполнителя не засчитывались вместо собственных проверок. Полный test:tree запускал исполнитель. Независимо повторены сборка, Vitest, профильная регрессия и исходный сценарий.

## Repeated checks

[Артефакты проверки](../../.tasks/TASK-027-T2-FT-001-W8/verify/). Для повтора из корня с отдельным каталогом для снимков и тестовых бинарников выполнить

```bash
source /tmp/rodnik-tools.AuyyRwy2/env
export GOPROXY=off npm_config_offline=true
D=$(mktemp -d)
cp .tasks/TASK-027-T2-FT-001-W8/verify/*.cjs "$D/"
npm --prefix frontend run build:stage
go -C backend test -c -o "$D/rodnik.test" ./cmd/rodnik
go -C backend test -c -o "$D/cluster.test" ./access
cd frontend
node "$D/group-search.cjs" "$D"
node_modules/.bin/vitest run src/tree
node_modules/.bin/playwright test group-drag.spec.ts -g 'Группа за краем' --output="$D/output" --reporter=list
node "$D/portrait-hit.cjs" "$D"
node "$D/tap-events.cjs" "$D"
```

[vue-tsc и сборка stage](../../.tasks/TASK-027-T2-FT-001-W8/verify/build.log) прошли, [Vitest](../../.tasks/TASK-027-T2-FT-001-W8/verify/unit.log) 15/15, [Playwright](../../.tasks/TASK-027-T2-FT-001-W8/verify/edge.log) 1/1 с четырьмя вариантами, git diff --check -- frontend без замечаний. [Повтор исходного сценария](../../.tasks/TASK-027-T2-FT-001-W8/verify/group-search.log) подтвердил 1 после поиска и навигации на обоих экранах. Локальный Go httptest TLS /stage, Chromium 1440 × 900 и Pixel 5 393 × 727, отдельные контексты, одноразовые логины, вымышленная семья Нигины. Запросы вне origin заблокированы. PostgreSQL на отдельном Unix-сокете с проверкой data_directory, контексты закрыты, каталоги кластеров удалены во всех запусках. Проверки на физических устройствах отложены по плану.

## New targeted probes

[Проба по экранным координатам](../../.tasks/TASK-027-T2-FT-001-W8/verify/portrait-hit.cjs) и [замеры](../../.tasks/TASK-027-T2-FT-001-W8/verify/portrait-hit.log). Для проверки доступности использованы elementFromPoint и события мыши и касания точно в центре портрета без автопрокрутки локатора. Результаты приведены в порядке широкий экран, Pixel 5.

- FT-001-AC-011, REQ-039/041. После свободного переноса за Рано смещение обоих портретов одинаково, центр на месте с погрешностью менее 1 CSS px. Высота холста и видимой области 715/496 и 560/393. При прокрутке на 219 и 167 px обе кнопки видны, концы одной кривой Рано — Малика совпадают с центрами с ошибкой 0 px. [Широкий экран](../../.tasks/TASK-027-T2-FT-001-W8/verify/scrolled-wide.png), [Pixel 5](../../.tasks/TASK-027-T2-FT-001-W8/verify/scrolled-pixel.png). Регрессия дополнительно дала запас вверх 187 и 135 px.
- FT-001-AC-016, REQ-001/026/027. После снятия выделения и возврата прокрутки в начало выбор Малики открывает её карточку. Кнопка выбрана, ближайшая граница области в 76 и 64,8 px, получен доверенный click именно по Малике на обоих профилях.
- FT-001-AC-015, REQ-001. Через карточку Рано вернулись к Малике. Повторные замеры и нажатия дали те же результаты, обе позиции относительно Нигины сохранились. Путь связи совпал с центрами на всех трёх этапах.

Диагностика наблюдения из green/edge-first.log. [Дополнительный тест](../../.tasks/TASK-027-T2-FT-001-W8/verify/quick-tap.log) с паузой 200 мс вместо 2100 после одного синтетического touchMove воспроизвёл пропуск первого «Готово». [События Chromium](../../.tasks/TASK-027-T2-FT-001-W8/verify/tap-events.log) показали pointerup и touchend без click и при выходе за край, и внутри прежней области. При движении в 20 шагов и тех же 200 мс в обоих случаях получен click и выделение снято. Привязка к изменению геометрии не подтверждена. Физический телефон не проверялся.

## Verdict

VERDICT: PASS

Рекомендация владельцу /autopilot — закрыть TASK-027 и повторить /red-verify --feature FT-001. Статус задачи и checkpoint не менялись.
