# Verification — TASK-014-T2-FT-001-W4

## What was verified

Попытка 1. [Карточка](../../.memory-bank/tasks/TASK-014-T2-FT-001-W4.task.json) в индексе одна, in_progress, T2, W4. TASK-009 done. Ревизия плана FT-001 и Backbone 2. [Передача](handoff.md), [ход работы](progress.md). Проверено выделение группы мышью и касанием по FT-001-AC-009, REQ-039 и REQ-041.

## Verification basis

- [Критерий](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-009), раздел «Производительность интерфейса», [PRD](../../.memory-bank/prd.md#выделение-нескольких-человек). Только формирование, сохранение за экраном и снятие группы. Перенос и изменение размеров группы относятся к другим задачам.
- [AD-002](../../.memory-bank/architecture/system-architecture.md#ad-002), [фронтенд](../../.memory-bank/architecture/frontend-architecture.md) — стек, организация кода, центр, управление деревом. [Дизайн](../../.memory-bank/guides/design.md) — оформление, управление и сдвоенная аватарка. Учитывались docs/design/rodnik-preferences.json и docs/Front-optimisation.md.
- Проверены видимые обводки, точные ID, неподвижность центра, отсутствие перехода в другие действия. Данные вымышленные, Chromium 151.0.7922.34, https://family.test перехвачен внутри Playwright, для каждого сценария новый контекст с закрытием в finally. БД и внешние сервисы не нужны.

## Executor claim path

FT-001-AC-009, попытка 1. В [RED](../../.tasks/TASK-014-T2-FT-001-W4/red.log) рамка дала пустое множество вместо троих и вместо двух супругов, отсутствовала кнопка «Выбрать». [GREEN](../../.tasks/TASK-014-T2-FT-001-W4/green.log) на тех же сценариях подтверждает ожидаемые ID. Команды и ссылки на снимки в [progress.md](progress.md).

## Task-scoped checklist

- [x] Рамка учитывает центры. В группе Аня, Борис и Яна. Край Олега и закреплённая пара пропущены. Ctrl по обеим половинам ничего не изменил, по Борису оставил двоих. Фон и Esc очистили выбор. При двух браках выделились Вера и Лола.
- [x] На Pixel 5 кнопка «Выбрать», касания, уход за экран, возврат, повторное касание и «Готово» дали ожидаемые ID. Новая проверка подтвердила восстановление обычного действия по касанию.
- [x] Выбор не активировал карточку, сравнение или поиск родства. Проверены DOM, обращения к API и обработчики выбора.

## Regression / non-goals

В frontend/src/tree/ геометрия проверяется без Vue в portraitSelection.ts, состояние группы живёт в FamilyTree.vue отдельно от выбранной карточки, используется personId. Рамка обновляется через requestAnimationFrame, итог считается по позиции отпускания. Сохранения геометрии в семейные данные и новых межмодульных взаимодействий нет. Выходы за advisory touched_files обоснованы тестом геометрии, русскими подписями в stage.ts и регистрацией сценария в package.json. Жёстких границ по файлам нет.

## Quality gates evidence

Сборка с vue-tsc, Vitest 10/10, Playwright 12/12 прошли. Проверки на физическом устройстве отложены владельцем.

## Reused execute evidence

Результаты исполнителя для зачёта проверок не переиспользовались.

## Repeated checks

Локальный повтор недорог и проверяет текущую сборку. Из корня проекта после source /tmp/rodnik-tools.AuyyRwy2/env выполнены команды ниже. [Сборка](../../.tasks/TASK-014-T2-FT-001-W4/verify-build.log), [Vitest](../../.tasks/TASK-014-T2-FT-001-W4/verify-vitest.log), [Playwright](../../.tasks/TASK-014-T2-FT-001-W4/verify-tree.log), [снимки](../../.tasks/TASK-014-T2-FT-001-W4/verify-tree) для 1280×860 и Pixel 5 (393×727).

```sh
npm --prefix frontend run build:stage
(cd frontend && ./node_modules/.bin/vitest run src/tree)
(cd frontend && ./node_modules/.bin/playwright test tree-layout.spec.ts tree-navigation.spec.ts tree-zoom.spec.ts portrait-drag.spec.ts tree-selection.spec.ts --reporter=list --output=../.tasks/TASK-014-T2-FT-001-W4/verify-tree)
```

## New targeted probes

Команда из корня после сборки — `node .tasks/TASK-014-T2-FT-001-W4/verify-selection.cjs`. [Сценарий](../../.tasks/TASK-014-T2-FT-001-W4/verify-selection.cjs), [координаты и ID](../../.tasks/TASK-014-T2-FT-001-W4/verify-selection.log). В первом черновике пробы поправил направление рамки по фактической раскладке, где дети выше владельца.

- FT-001-AC-009, 1366×900, масштаб 120%, четыре одинаковых имени. Рамка справа снизу влево вверх пересекает край k3, его центр остаётся за пределами рамки. Сплошная обводка 4 CSS px до масштабирования только у [k0, k1, k2](../../.tasks/TASK-014-T2-FT-001-W4/verify-reverse1.png). Ctrl оставил [k0, k2](../../.tasks/TASK-014-T2-FT-001-W4/verify-two.png), Esc снял выбор. Ctrl добавил k3, фон очистил. При двух браках выделились [s и t](../../.tasks/TASK-014-T2-FT-001-W4/verify-reverse2.png), координаты владельца не изменились.
- Тот же критерий в Pixel 5. Оба выбранных портрета [k11 и k12](../../.tasks/TASK-014-T2-FT-001-W4/verify-touch.png) исчезли из DOM при прокрутке и [вернулись](../../.tasks/TASK-014-T2-FT-001-W4/verify-return.png) с обводками, координаты k11 совпали. Повторное касание оставило k11. «Готово» очистило группу и обычное касание вновь выбрало человека для карточки. При выделении в обеих ширинах единственный запрос к данным дерева — GET /api/tree.

## Verdict

VERDICT: PASS

## Handoff

Закрытие TASK-014 передано /autopilot. Статус не менял. Повышение уровня и исправления не требуются.
