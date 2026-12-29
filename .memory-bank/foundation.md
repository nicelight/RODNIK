---
description: "RODNIK V1. Решение о минимальной работающей основе перед разработкой функций."
status: draft
---
# Foundation Dev Path

Foundation decision: blocked

В репозитории есть документация и её проверки. Приложения, хранилища и проверенного способа запуска пока нет.

Приняты [фронтенд на Vue 3](architecture/frontend-architecture.md), [пять модулей](contracts/boundary-map.md#modules), [бэкенд на Go](architecture/system-architecture.md#ad-004), [PostgreSQL](architecture/system-architecture.md#ad-007) и [общий HTTP API сайта и Mini App](contracts/http-api.md). Решение о Foundation принимает владелец проекта в `/spec-design` после выбора [хранилища оригиналов, условий интеграции с внешними сервисами и среды пилота](spec-backbone.md#open-design-questions). Нужно ли до разработки продуктовых функций отдельно проверить [локальный запуск и воспроизведение сбоев агентом](architecture/system-architecture.md#как-проверить-удобство-для-агента), запись и повторное чтение данных, границы доступа и подключение каналов интервью?

Вопрос затрагивает [все функции V1](requirements.md#traceability-rtm). Для определения необходимого минимума существенны [первая связь в дереве](features/FT-001-first-family-tree.md#ft-001-ac-001), [ограничение доступа](features/FT-016-event-visibility.md#ft-016-ac-004) и [сохранность голоса](features/FT-020-interview-recordings.md#ft-020-ac-002). Приёмка самих функций остаётся в продуктовом плане.
