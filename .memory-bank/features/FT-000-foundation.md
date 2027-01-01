---
description: "FT-000. Проверка сохранения и чтения до первой продуктовой функции."
status: draft
lifecycle: verified
---
# FT-000 · Foundation

Техническая псевдофункция без продуктового эпика. [REQ-000](../requirements.md#req-000) проверяет, что запись, сделанная с одного экрана, доступна в новом браузерном контексте после перезапуска Go. [Первая связь в дереве](FT-001-first-family-tree.md#ft-001-ac-001) остаётся в FT-001.

[План задач](../tasks/plans/IMPL-FT-000.md) следует [условиям приёмки](../foundation.md#foundation-exit-criteria). Для W0 достаточно [точки входа Go](../architecture/system-architecture.md#main-architecture-units), [экрана Vue](../architecture/frontend-architecture.md#стек), [двух операций OpenAPI](../contracts/http-api.md#тестовая-запись) и [временной БД](../testing/postgresql-integration.md#запись-для-локальной-проверки). [Предметные модули](../contracts/boundary-map.md#purpose) появятся вместе с их функциями.

В W1 добавлены [запуск](../requirements.md#запуск-stage) и [выкладка](../requirements.md#выкладка-stage) технической оболочки на stage. Результат локальной W0 сохраняется.

## Состояния интерфейса

При изменении локального экрана [проверь исход записи](../guides/frontend-state.md#доступ-и-сохранность). После ошибки БД не показывай успех или ID предыдущей записи как результат новой. Сохрани введённое значение.
