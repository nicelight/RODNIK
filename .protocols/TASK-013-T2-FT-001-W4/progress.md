# Progress — TASK-013-T2-FT-001-W4

## Claim-linked RED / GREEN (T2/T3)
- attempt: 1
- applicability: applicable
- accepted claim locator(s): FT-001-AC-006 (REQ-039)
- RED command/probe: npm --prefix frontend run build:stage, затем из frontend ./node_modules/.bin/playwright test portrait-drag.spec.ts --reporter=list
- RED observation and evidence: [сборка](../../.tasks/TASK-013-T2-FT-001-W4/red-build.log) прошла. [В обоих прогонах](../../.tasks/TASK-013-T2-FT-001-W4/red.log) Вера осталась в исходной точке при пролёте через Умара. Отклонение мышью 140 CSS px, касанием 98 CSS px.
- GREEN command/probe: те же команды, затем npm --prefix frontend run build:stage и npm --prefix frontend run test:tree с дополнительной проверкой отпускания.
- GREEN observation and evidence: [первичный прогон](../../.tasks/TASK-013-T2-FT-001-W4/drag.log), [итоговая сборка](../../.tasks/TASK-013-T2-FT-001-W4/build.log) и [9 Vitest и 9 Playwright](../../.tasks/TASK-013-T2-FT-001-W4/tree.log) прошли. Вера мышью (650, 411.75) → (920, 401.75), касанием в Pixel 5 (147.5, 313.25) → (325.5, 303.25). Обе кривые Али—Вера и Али—Умар проверены по ID кнопок и координатам концов с допуском менее 1 CSS px на ось во время движения и после отпускания. Али и Лола при одном браке неподвижны. При двух браках Али закреплён, Лола и Зоя по очереди сдвинуты на 75 px мышью и 54 px касанием. Выбор не открывался.
- claim-equivalent probe changes and rationale: к исходным сценариям добавлен burst из двух pointermove и pointerup до кадра. При смещениях 10, 25 и 50 px итоговый x равен 970 (920 + 50). MutationObserver отметил изменения стиля и геометрии только Веры и path 0. В Vitest соседняя кривая заморожена. Пересчёт инцидентных связей использует индекс. Перестроение раскладки на pointermove отсутствует.
- skipped probes or gaps (if any): по плану телефон отложен. На физическом устройстве плавность не оценивалась. Chromium, отдельные закрытые контексты с локальными ответами без сервера и БД.

## Изменения
В frontend/src/tree/FamilyTree.vue — Pointer Events, захват, обновление через requestAnimationFrame, сохранение по personId в состоянии экрана. В frontend/src/tree/portraitDrag.ts — проекция, координаты и пересчёт инцидентных связей без Vue. Данные семьи и API не менялись. frontend/portrait-drag.spec.ts проверяет жесты. Дополнительно frontend/src/tree/portraitDrag.test.ts для Vitest и frontend/package.json для запуска с test:tree. Жёсткие границы не заданы, запрещённые области не затронуты. Новые решения по архитектуре не нужны.

## Повтор после проверки · Claim-linked RED / GREEN
- attempt: 2
- applicability: applicable
- accepted claim locator(s): FT-001-AC-006 (REQ-039)
- retry correction basis: [проверка попытки 1](verification.md), разрешённый повтор в AUTONOMOUS-RUN/status.md. Исходное подтверждение RED сохранено, GREEN попытки 1 только историческое.
- RED command/probe: прежний RED выше, дополнительно node .tasks/TASK-013-T2-FT-001-W4/verify-drag.cjs перед исправлением.
- RED observation and evidence: [подтверждение замечаний](../../.tasks/TASK-013-T2-FT-001-W4/retry-before.log), ширина после приближения 1440 px, видимость Веры 0. Во время жеста вычисление инициалов всех пяти или шести имён в каждом профиле.
- GREEN command/probe: npm --prefix frontend run build:stage && npm --prefix frontend run test:tree && node .tasks/TASK-013-T2-FT-001-W4/verify-drag.cjs
- GREEN observation and evidence: код 0. [Сборка](../../.tasks/TASK-013-T2-FT-001-W4/retry-build.log), [9 Vitest и 9 Playwright](../../.tasks/TASK-013-T2-FT-001-W4/retry-tree.log), [неизменённый сценарий из проверки](../../.tasks/TASK-013-T2-FT-001-W4/retry-final.log). При 160% ширина 2067 px, прокрутка 627 px, фокус v, видимость выше 99,99% при обоих составах центра. На каждом из двух перемещений при одной и двух активных парах на 1440×900 и Pixel 5 вычислен инициал только Веры. Три линии совпали с центрами с допуском менее 1 px по оси, записи в API нет.
- claim-equivalent probe changes and rationale: в portrait-drag.spec.ts добавлен случай переноса на x=1290 с приближением до 160%, переходом к Вере и проверкой видимости от 99%. Сценарий независимой проверки повторён как есть, это подтверждение исполнителя.
- skipped probes or gaps (if any): физический телефон отложен. Предложений о переиспользовании нет.

Изменения в frontend/src/tree/ — FamilyTree.vue расширяет полотно при отпускании, сохраняя ось дерева. Дополнительный visibleFamily.ts выделяет прежнее правило ширины, portraitDrag.ts применяет его при восстановлении ручной позиции. Новые TreePortrait.vue и KinshipCurve.vue локализуют зависимости Vue от координат и кривой, чтобы обновлять только затронутые элементы. Публичных контрактов и сохранённых семейных данных изменения не касаются, границы и полномочия прежние.
