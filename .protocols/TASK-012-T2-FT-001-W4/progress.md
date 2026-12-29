# Progress — TASK-012-T2-FT-001-W4

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-005 (REQ-039)
- RED command/probe: npm --prefix frontend run build:stage, затем в frontend ./node_modules/.bin/playwright test tree-zoom.spec.ts --reporter=list
- RED observation and evidence: Ctrl оставил 72 вместо 36, нет кнопки «Приблизить». См. [red.log](../../.tasks/TASK-012-T2-FT-001-W4/red.log).
- GREEN command/probe: npm --prefix frontend run build:stage, npm --prefix frontend run test:tree, затем после дополнения проверок концов связей и колеса в frontend ./node_modules/.bin/playwright test tree-zoom.spec.ts --reporter=list с повторной сборкой перед запуском.
- GREEN observation and evidence: [сборка](../../.tasks/TASK-012-T2-FT-001-W4/build.log) успешна, [7 Vitest и 7 Playwright](../../.tasks/TASK-012-T2-FT-001-W4/tree.log), [оба сценария повторно](../../.tasks/TASK-012-T2-FT-001-W4/zoom.log). Пара защищена, отношение после отдаления 2. Концы обеих кривых в пределах 0,1 px от центров.
- claim-equivalent probe changes and rationale: дождаться кадра после tap перед замером, проверить совпадение SVG и дополнить синтетические WheelEvent обычным колесом Playwright. Устранено смещение центра на 0,5 px при нечётной ширине окна.
- skipped probes or gaps (if any): физический телефон отложен по плану. Изображения не подгружались.

## Размеры в CSS px
Два исходных подвижных портрета по 72 доведены до 80 общим масштабом.

| Действие | Али | Лола | Умар | Вера |
|---|---:|---:|---:|---:|
| Подготовка |111,11|111,11|80|80|
| Ctrl до минимума |111,11|111,11|40|80|
| Ctrl до максимума |111,11|111,11|160|80|
| Ctrl по обоим центральным |111,11|111,11|160|80|
| Отдаление |91,11|91,11|131,2|65,6|
| Телефон, начало и после − |70|70|50,39|50,39|
| Телефон, после + |77|77|55,43|55,43|

## Performance
[Запись Chromium](../../.tasks/TASK-012-T2-FT-001-W4/zoom.json.gz), Chromium 151.0.7922.34 с профилем Pixel 5, stage-сборка. 4 из 4 портретов на экране, две кривые, три цикла +/−. В 28 завершённых парах AnimationFrame (ts фазы f минус ts фазы s по id, в мс) медиана 13,99 мс, максимум 22,00 мс. Девять интервалов выше ориентира 16,7 мс. В трассе одно событие Scheduler::BeginFrameDropped. Продолжительность от начала работы до представления сама по себе не означает пропуск кадра. Гарантии 60 fps по этому замеру нет.

## Next step
/verify TASK-012-T2-FT-001-W4

## Попытка 2 — Claim-linked RED / GREEN (T2/T3)
- attempt: 2
- applicability: applicable
- accepted claim locator(s): FT-001-AC-005 (REQ-039), FT-001#производительность-интерфейса
- RED command/probe: в frontend ./node_modules/.bin/playwright test tree-zoom.spec.ts -g Ctrl --reporter=list
- RED observation and evidence: [red-2.log](../../.tasks/TASK-012-T2-FT-001-W4/red-2.log) три чтения до обновления, шесть при уже изменённом масштабе.
- GREEN command/probe: npm --prefix frontend run build:stage, затем в frontend ./node_modules/.bin/playwright test tree-zoom.spec.ts --reporter=list, из корня npm --prefix frontend run test:tree.
- GREEN observation and evidence: [build-2.log](../../.tasks/TASK-012-T2-FT-001-W4/build-2.log), [zoom-2.log](../../.tasks/TASK-012-T2-FT-001-W4/zoom-2.log), [tree-2.log](../../.tasks/TASK-012-T2-FT-001-W4/tree-2.log). Три чтения при scale(1), ноль при новом масштабе. Таблица размеров из первой попытки воспроизведена полностью, оба конца каждой связи совпадают с центрами с погрешностью менее 0,1 px. Сборка, 7 Vitest, 7 Playwright успешны.
- claim-equivalent probe changes and rationale: добавлено наблюдение за геттерами scrollWidth, clientWidth и clientHeight на основном контейнере в Playwright. Условия замера и данные прежние.
- skipped probes or gaps (if any): физические устройства по-прежнему отложены.

### Performance после исправления
[Запись попытки 2](../../.tasks/TASK-012-T2-FT-001-W4/zoom-2.json.gz). В том же Chromium с профилем Pixel 5, 4 из 4 портретов без фото, две кривые и три цикла кнопок. Для каждого FireAnimationFrame отобраны UpdateLayoutTree и Layout с тем же tid и ts в интервале от ts кадра включительно до ts + dur исключительно. Раньше шесть из 24 вызовов содержали обе операции, теперь в 24 вызовах нет ни одной. Из 28 пар AnimationFrame по прежней методике медиана 14,05 мс, максимум 21,591 мс, десять выше 16,7 мс, одно Scheduler::BeginFrameDropped. Устранён принудительный layout, ускорение по длительности кадров не подтверждено.

Следующий шаг — /verify TASK-012-T2-FT-001-W4 по попытке 2.
