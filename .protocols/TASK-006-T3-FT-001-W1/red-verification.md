---
description: "Независимая проверка регистрации, повторного входа через Telegram и отзыва сеанса."
status: active
---
# Red Verification — TASK-006-T3-FT-001-W1

## Semantic target

Попытка 1, b86da51. Первый этап REQ-031 и [FT-001-AC-004](../../.memory-bank/features/FT-001-first-family-tree.md#ft-001-ac-004). [Проверенный Telegram ID](../../.memory-bank/contracts/resource-access.md#вход-на-сайте-без-номера) после предупреждения и согласия даёт один аккаунт без номера. [Сеансы](../../.memory-bank/domains/account-access.md#сеанс) выдаются независимо и отзываются по текущему ключу.

## Evidence and adversarial coverage

[Функциональная проверка](verification.md) дала VERDICT: PASS. Сопоставлены [журнал семи проверок](../../.tasks/TASK-006-T3-FT-001-W1/verify-gates.log), [проверка двух аккаунтов](../../.tasks/TASK-006-T3-FT-001-W1/verify-sessions.log), исходники проверок и изменения b86da51. Прослежены [экран и предупреждение](../../frontend/src/access/TelegramSignIn.vue), [HTTP и cookie](../../backend/access/telegram_http.go), [проверка и выдача сеанса](../../backend/access/telegram_sign_in.go), [запросы](../../backend/access/telegram_sign_in.sql), [ограничения хранения](../../backend/migrations/00001_telegram_sign_in.sql) и раздельная регистрация маршрутов W0 и stage. Сверены формат вызова JS и состав подтверждения по [документации Telegram Login](https://core.telegram.org/bots/telegram-login). Действий с реальным аккаунтом и выкладки не было.

[Независимый тест](../../.tasks/TASK-006-T3-FT-001-W1/red_session_test.go) воспроизводится в чистой временной копии backend на b86da51. Поместить файл в backend/access этой копии, выполнить из её корня `GOPROXY=off GOFLAGS=-buildvcs=false go -C backend test -count=1 -v ./access -run '^TestRedSession$'` с локальными инструментами и кешем. В обоих прогонах использованы вымышленные данные, локальный ключ и отдельный кластер testpostgres, удалённый после проверки.

[Результат](../../.tasks/TASK-006-T3-FT-001-W1/red-sessions.log). Новая попытка отменила предыдущую, регистрация с другим Client ID отклонена. До согласия в БД не было аккаунтов, меток и сеансов. Два одновременных подтверждения одной попытки повторного входа дали 204 и 401. На двух устройствах сохранился один аккаунт с двумя разными сеансами. После выхода и пересоздания сервиса старый ключ и одна метка доступа не дали. Повторный вход сохранил метку, выдал новый ключ и не изменил срок другого сеанса. Один сеанс истёк 1 марта, второй оставался действительным.

## Admitted findings

none

## Operator questions

none

## Verdict

SEMANTIC_VERDICT: semantic-pass

## Owner handoff

Оркестратору учесть [отчёт](../../.tasks/TASK-006-T3-FT-001-W1/TASK-006-T3-FT-001-W1-S-RED-VERIFY-final-report-docs-01.md) и функциональную проверку при закрытии TASK-006. Возобновление проверки не требуется.
