---
description: Независимая проверка первой связи при одновременном выходе и чтении с другого устройства.
status: active
---
# Red Verification — TASK-008-T3-FT-001-W3

## Semantic target
- [Попытка 1](context.md), [FT-001-AC-001](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-001), REQ-001 и REQ-028. После регистрации в браузере достаточно своей карточки и имени родителя. На втором устройстве видны те же люди и связь с тем же направлением.
- [Дерево](../../.memory-bank/domains/family-tree.md#добавление-родных) записывает новую карточку и связь вместе. [Доступ](../../.memory-bank/contracts/resource-access.md#полномочия-на-действие) подтверждает право участника на действие. [HTTP](../../.memory-bank/contracts/http-api.md#семейное-дерево) при отказе не раскрывает семейных данных.

## Evidence and adversarial coverage
- [Функциональная проверка](verification.md) дала VERDICT: PASS. Сверил [маршруты и тесты](progress.md#изменения), [прогон Go и Playwright](../../.tasks/TASK-008-T3-FT-001-W3/verify-gates.log), [откат на COMMIT и разделение тёзок](../../.tasks/TASK-008-T3-FT-001-W3/verify-parent.log). Автоматический сценарий до первой связи занял 787 мс. На [телефоне](../../.tasks/TASK-008-T3-FT-001-W3/phone.png) и [компьютере](../../.tasks/TASK-008-T3-FT-001-W3/desktop.png) обе подписи и линия видны. После перезапуска Go совпали ID, подмена ребёнка дала пустой 403 на обоих устройствах.
- От [формы](../../frontend/src/tree/FamilyTree.vue) с X-Rodnik через OpenAPI проследил [запись](../../backend/tree/add_parent.go). Публичная операция [ForAddParent](../../backend/access/tree_membership.go) сверяет сеанс, членство и ID ребёнка с привязкой участника. Дерево использует полученные значения в одной транзакции. Оба конца связи ограничены карточками одного дерева.
- [Независимый тест](../../.tasks/TASK-008-T3-FT-001-W3/red_parent_overlap_test.go) и [журнал](../../.tasks/TASK-008-T3-FT-001-W3/red-overlap.log). Через stageRoutes задержал вставку связи после создания карточки, дождался блокировки одновременного выхода. Чтение с компьютера вернуло исходное дерево. После отмены запроса обработчик вернул пустой 503, выход завершился с 204. Повтор с прежним сеансом получил пустой 401. Через новое подключение pgx и sqlc остались один человек, одна карточка и ноль связей. После добавления с компьютера стало два человека, две карточки и одна связь с прежним ребёнком. Его ID, имя и ревизия сохранились.
- Только локальные обработчики, вымышленные данные и отдельный кластер testpostgres. Удаление кластера подтверждено. Для воспроизведения из корня проекта применить Go overlay.

```bash
source /tmp/rodnik-tools.AuyyRwy2/env
T=TASK-008-T3-FT-001-W3
overlay=$(mktemp)
printf '{"Replace":{"%s/backend/cmd/rodnik/red_parent_overlap_test.go":"%s/.tasks/%s/red_parent_overlap_test.go"}}' "$PWD" "$PWD" "$T" > "$overlay"
GOPROXY=off go -C backend test -overlay "$overlay" -count=1 -v -run '^TestRedParentOverlap$' ./cmd/rodnik
```

## Admitted findings
- none

## Operator questions
- none

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff
- [Отчёт](../../.tasks/TASK-008-T3-FT-001-W3/TASK-008-T3-FT-001-W3-S-RED-VERIFY-final-report-docs-01.md).
- Оркестратору /autopilot закрыть TASK-008-T3-FT-001-W3 по результатам обеих проверок.
- Resume route: n/a
