---
description: "Семантическая проверка серверной части FT-035-AC-003, TASK-040-T3-FT-035-W1."
status: active
---
# Red Verification — TASK-040-T3-FT-035-W1

## Semantic target

- Серверная часть [FT-035-AC-003](../../.memory-bank/features/FT-035-user-settings.md#ft-035-ac-003) по REQ-046. Выбор следует аккаунту при повторном входе и на другом устройстве.
- [Карточка](../../.memory-bank/tasks/TASK-040-T3-FT-035-W1.task.json) и её прямые входы задают [HTTP API](../../.memory-bank/contracts/http-api.md#оформление-пользователя), [сеанс сайта](../../.memory-bank/contracts/http-api.md#передача-сеанса), [владельца хранения](../../.memory-bank/domains/account-access.md#оформление-пользователя) и [границы записи](../../.memory-bank/contracts/boundary-map.md#dependency-graph).

## Evidence and adversarial coverage

- Функциональная проверка прошла. Сверены [протокол](verification.md), [отчёт с командами](../../.tasks/TASK-040-T3-FT-035-W1/TASK-040-T3-FT-035-W1-S-VERIFY-final-report-code-01.md) и исходник локальной пробы с её выводом. Контрольные суммы файлов backend и побайтовая сверка TypeScript связали проверку с текущими файлами.
- В [обработчиках](../../backend/access/account_palette_http.go) и [запросах sqlc](../../backend/access/account_palette.sql) проверены выбор владельца по сеансу сайта, граница срока действия, блокировка строки сеанса при записи и возврат сохранённого значения. Сопоставлены [SQL-миграция](../../backend/migrations/00015_account_palette.sql), [OpenAPI](../../backend/rodnik.openapi.yaml), генерации Go и TypeScript и проверка заголовка при PATCH.
- Запись ограничена `accounts.palette`. Функциональная проба подтверждает исходное значение для старого и нового аккаунта, независимый выбор получившего прежнюю карточку нового владельца и сохранность остальных полей аккаунта, сеансов и семейных данных.
- Локальный прогон с вымышленными данными подтверждает разные значения у двух родственников, повтор записи, выход и новый вход, перезапуск Go на прежней БД. Проверены попытка передать ID владельца, неверный заголовок, служебный, истёкший и отозванный ключи сеанса, одна ссылка интервью и недоступная БД. Использованы результаты существующего прогона.

## Admitted findings

none

## Operator questions

none

## Verdict

SEMANTIC_VERDICT: semantic-pass

## Owner handoff

- [Итоговый отчёт](../../.tasks/TASK-040-T3-FT-035-W1/TASK-040-T3-FT-035-W1-S-RED-VERIFY-final-report-docs-01.md).
- Владельцу /autopilot принять решение о закрытии TASK-040 перед переходом к TASK-041.
- Возобновление семантической проверки не требуется.
