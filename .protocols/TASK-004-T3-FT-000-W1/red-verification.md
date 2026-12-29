---
description: "Независимая проверка изоляции Foundation Stage."
status: active
---
# Red Verification — TASK-004-T3-FT-000-W1

## Semantic target

[Запуск stage](../../.memory-bank/requirements.md#запуск-stage) без доступа к тестовым операциям и миграции W0.

## Evidence and adversarial coverage

[Функциональная проверка](verification.md) прошла. Независимо повторены проверки Go с перемешиванием порядка два раза (`go -C backend test -count=2 -shuffle=on ./cmd/rodnik`). На временных кластерах проверены отдельный реестр Goose без probe_records, повтор штатной миграции с сохранением строки, отказ GET и POST локальной операции и ответ 503 после остановки БД. Проверены [выбор режима](../../backend/cmd/rodnik/main.go) и [маршруты](../../backend/cmd/rodnik/stage.go). Три попарные комбинации флагов stage, migrate и local-test завершились отказом до запуска. В собранной frontend/dist-stage отсутствуют адреса /_test/records и /settings, PGPASSWORD и строки тестового экрана.

## Admitted findings

none

## Operator questions

none

## Verdict

SEMANTIC_VERDICT: semantic-pass

## Owner handoff

Оркестратор может закрыть TASK-004 и перейти к проверке выкладки TASK-005. [Прогон на чистой БД](../../.tasks/TASK-004-T3-FT-000-W1/runtime.log).
