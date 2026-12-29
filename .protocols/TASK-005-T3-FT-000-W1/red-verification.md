---
description: "Независимая проверка ручной выкладки Foundation на stage."
status: active
---
# Red Verification — TASK-005-T3-FT-000-W1

## Semantic target

[REQ-000](../../.memory-bank/requirements.md#выкладка-stage) и [Foundation W1](../../.memory-bank/foundation.md#foundation-stage). Ручное обновление и возврат приложения сохраняют PostgreSQL. Stage работает через HTTPS без резервирования и доступа к W0.

## Evidence and adversarial coverage

[Функциональная проверка](verification.md) прошла. Независимый GET `/readyz` вернул 200 и `ok` с проверенным TLS. [Обработчик](../../backend/cmd/rodnik/stage.go) проверяет БД через PingContext и не регистрирует операции W0.

Сверены [состав образа](../../deploy/Dockerfile), [порядок обновления и отката](../../deploy/stage-release.sh) и [сети и том](../../deploy/compose.yaml). SHA-256 трёх серверных файлов совпадают с [журналом](../../.tasks/TASK-005-T3-FT-000-W1/stage-verification.log). БД вне сети web, порты не опубликованы. В [первой версии](../../.tasks/TASK-005-T3-FT-000-W1/before-update.log), [после обновления](../../.tasks/TASK-005-T3-FT-000-W1/after-update.log) и сейчас совпадает время записи Goose. При откате меняется только приложение.

## Admitted findings

none

## Operator questions

none

## Verdict

SEMANTIC_VERDICT: semantic-pass

## Owner handoff

Владельцу задачи записать [результат](../../.tasks/TASK-005-T3-FT-000-W1/TASK-005-T3-FT-000-W1-S-RED-VERIFY-final-report-docs-01.md) в карточку. Возобновление проверки не требуется.
