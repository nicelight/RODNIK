---
description: "Основания для декомпозиции RODNIK V1, вопросы проектирования и готовность архитектуры."
status: active
---
# SDD Spec Backbone

## Pre-PRD Spec Status
- Status: ready_for_prd
- Last updated: 2026-12-29
- Notes: [Бриф](analysis/brief.md#decision) остаётся основой V1. В PRD определены условия [смены номера](prd.md#смена-номера-для-входа) и [первого входа через Telegram](prd.md#первый-вход-через-telegram-в-существующий-аккаунт). [Открытые вопросы V2](prd_v2.md#unresolved-blockers) относятся к следующей версии.

## Decomposition Inputs
- User scenarios: [Четыре сценария пилота](prd.md#как-проверить-замысел) охватывают первую связь, совместную работу над карточкой, голос старшего родственника и переписку. [Пример с новосельем](product.md#как-это-выглядит-в-семье) связывает личную историю, хронику и доступ к альбому.
- Domain model: [Словарь](glossary.md) разделяет человека и аккаунт, владельца и автора, создателя и участника события, рассказ и сообщение. [Инварианты](invariants.md) связывают эти роли с сохранностью истории и правами.
- Constraints: [Сохранность данных](constitution.md#сохранность-данных), одинаковые права на телефоне и компьютере, [браузер без установки](prd.md#первый-вход), интервью также в Telegram. [Русский интерфейс](prd.md#язык-первой-версии) сохраняет написание семейных материалов. Для старшего родственника важен самостоятельный голосовой ответ. Пять минут до первой связи — ориентир наблюдения.
- Non-goals: [Границы запуска](prd.md#границы-первой-версии) исключают платежи, личные чаты, группы, календарь, массовый импорт и экспорт. [V2](product_v2.md) отдельно развивает языки интерфейса, объединение деревьев, восстановление версий, обработку интервью и архив сообщений.
- Risks: при смене владельца или удалении аккаунта можно потерять связи и авторство, при повторном показе снимка или обсуждения — раскрыть закрытый материал. При сбое обработки голоса под угрозой оригинал. Ожидаемые результаты задают [правила сохранности и видимости](invariants.md) и [проверки на заполненном дереве](prd.md#как-проверить-замысел).
- Boundary hints: для родства и согласования правок нужны одни и те же семейные связи. Карточка и хроника показывают событие с его текущими правами. Обсуждение следует доступу к месту разговора. Сайт и бот ведут интервью по одним правилам. [Карта модулей](contracts/boundary-map.md#modules) определяет владельцев данных.
- Lifecycle hints: [Приглашение](prd.md#приглашение-в-дерево) и [управление карточкой](prd.md#редактирование-карточек), [событие](prd.md#таймлайн-жизни) и [интервью](prd.md#интервью-в-карточке-события) меняются независимо в указанных ниже пределах.

| Что меняется | Что важно сохранить при разделении функций |
|---|---|
| Приглашение и карточка | Отзыв и использование закрывают ссылку. «Это я» сохраняет карточку. [Возраст ребёнка](prd.md#карточка-ребёнка), [три подтверждения смерти и их отмена владельцем](prd.md#подтверждение-смерти-владельца), [удаление аккаунта](prd.md#удаление-аккаунта) влияют на управление по разным причинам. |
| [Смена номера](prd.md#смена-номера-для-входа) | Нужны SMS на новый номер и от нуля до двух подтверждений в зависимости от числа зарегистрированных прямых родственников. Семь суток работают оба номера. Для досрочного отключения старого номера нужен отдельный запрос. При отключении завершаются все его сеансы. |
| Правка | [Запрос](prd.md#правила-поколений) можно перенаправить. До решения или при отказе остаётся прежнее значение. После применения видны изменение, автор и при необходимости одобривший его родственник в [журнале](prd.md#история-изменений). |
| Событие | [Участие и личный таймлайн](prd.md#подтверждение-участия) независимы от появления [альбома и хроники](prd.md#семейная-хроника). Статус события у создателей и [видимость материалов](prd.md#доступ-к-семейному-архиву) могут различаться. При смене доступа меняется и видимость [переписки](prd.md#чаты). |
| Интервью | [Отправка ответа](prd.md#рассказ-о-себе-по-ссылке) сохраняет запись до появления подписи и завершения беседы. Пауза сохраняет контекст. [Напоминания](prd.md#напоминания-в-telegram) относятся к Telegram. |

## Open Design Questions

Принятые решения собраны в [Architecture Spine](architecture/system-architecture.md#architecture-spine). Правила [входа](contracts/resource-access.md#вход-в-rodnik) и [сеансов](contracts/resource-access.md#серверные-сеансы) определяет «Доступ».

Отложены выбор сервиса [доставки SMS на +992](contracts/resource-access.md#подтверждение-номера) и вопрос о десятидневном ожидании при [смене номера и досрочном отключении](prd.md#смена-номера-для-входа).

- Как запускать изолированный PostgreSQL и [проверять изменения](architecture/system-architecture.md#как-проверить-удобство-для-агента) на заполненной базе без действующих внешних сервисов?
- Какой контекст и какие данные можно передавать для распознавания речи и подготовки следующего вопроса?
- На какой срок выдавать [разрешение на получение файла](contracts/resource-access.md#выдача-файла)?
- Какую среду запуска выбрать для пилота и какой [минимум требуется до разработки функций](foundation.md)?

Срок выпуска [Mini App](architecture/frontend-architecture.md#telegram-mini-app) пока открыт. Для [подписей без медиа](architecture/frontend-architecture.md#подписи-и-переход-в-полную-версию) и других текстовых сведений о родственниках остаётся вопрос согласия по [§ 5.2(i) правил платформы](https://telegram.org/tos/bot-developers#5-2-operation).

[Ограничения Telegram](../docs/tgMiniApp-requirements.md) касаются и бота. До утверждения обработки голоса нужно сверить [начало интервью](prd.md#рассказ-о-себе-по-ссылке) и [удаление данных](prd.md#удаление-аккаунта) с [условиями для ботов, §§ 4.2–4.3](https://telegram.org/tos/bot-developers) и [ограничениями на использование контента для AI](https://telegram.org/tos/content-licensing). Открыты вопросы согласия на обработку, его отзыва и сохранения материалов. Если потребуется изменить поведение V1, решение принадлежит владельцу продукта через `/write-prd`.

## Backbone Area Matrix
| Area | Status | Authoritative source | Notes |
|---|---|---|---|
| architecture_style | authoritative | [AD-001](architecture/system-architecture.md#ad-001), [AD-002](architecture/system-architecture.md#ad-002), [AD-004](architecture/system-architecture.md#ad-004), [AD-009](architecture/system-architecture.md#ad-009) | Монолит на Go и общий фронтенд Vue 3 для сайта и Mini App. В обеих частях используем вертикальные срезы. |
| source_of_truth | authoritative | [AD-003](architecture/system-architecture.md#ad-003), [редактор](architecture/frontend-architecture.md#редактирование-карточки) | Изменения применяет серверный владелец данных. Черновик и ожидающая правка не меняют опубликованную карточку. |
| module_boundaries | authoritative | [Карта границ](contracts/boundary-map.md#modules), [AD-006](architecture/system-architecture.md#ad-006) | Пять модулей вызывают публичные функции по карте. Отдельная операция DeleteAccount координирует удаление без собственных таблиц. |
| user_scenarios | authoritative | [Пилот](prd.md#как-проверить-замысел), [смена номера](prd.md#смена-номера-для-входа) | Четыре сценария пилота, [регистрация без таджикского номера](prd.md#иностранный-аккаунт), смена номера и [возврат в прежнее дерево через Telegram](prd.md#первый-вход-через-telegram-в-существующий-аккаунт). |
| constraints | authoritative | [Конституция](constitution.md), [инварианты](invariants.md), [цель архитектуры](architecture/system-architecture.md), [Telegram Mini App](architecture/frontend-architecture.md#telegram-mini-app) | Сохранность, доступ, удобство для семьи, KISS, разработка силами агентов и возможность выполнять часть действий в Mini App. |
| non_goals | authoritative | [Границы запуска](prd.md#границы-первой-версии) | Учитываем только согласованные требования V1. |
| domain_model | blocked | [Словарь](glossary.md), [граф родства](architecture/system-architecture.md#граф-родства) | Принцип хранения непосредственных связей определён. Уточнить модель идентичности автора и привязки материалов при удалении аккаунта. |
| data_flow | blocked | [Совместные операции](architecture/system-architecture.md#data-flow), [повторы](contracts/boundary-map.md#повтор-голосового-ответа), [очистка](contracts/boundary-map.md#очистка-файлов), [AD-014](architecture/system-architecture.md#ad-014) | Согласованы [выбор беседы](contracts/boundary-map.md#выбор-беседы) и [возобновление работы после сбоя](architecture/system-architecture.md#фоновая-обработка). Открыта передача данных на обработку речи. |
| storage | blocked | [AD-003](architecture/system-architecture.md#ad-003), [AD-007](architecture/system-architecture.md#ad-007), [AD-013](architecture/system-architecture.md#ad-013) | PostgreSQL, pgx, sqlc, Goose и хранение серверных сеансов в PostgreSQL утверждены. Остались размещение закрытых оригиналов и проверка восстановления архива. |
| api_contracts | blocked | [AD-008](architecture/system-architecture.md#ad-008), [AD-010](architecture/system-architecture.md#ad-010), [HTTP API](contracts/http-api.md), [вход](contracts/resource-access.md#вход-в-rodnik) | Приняты REST, OpenAPI, ревизия карточки, net/http, вход и [передача сеанса](contracts/http-api.md#передача-сеанса). Принят [webhook Telegram](contracts/telegram-bot.md#приём-сообщений). Открыта доставка SMS. |
| event_message_contracts | authoritative | [AD-006](architecture/system-architecture.md#ad-006), [AD-014](architecture/system-architecture.md#ad-014), [Telegram-бот](contracts/telegram-bot.md) | Модули Go вызывают друг друга напрямую. Для бота определены приём, повторная доставка и [напоминания](contracts/telegram-bot.md#напоминания). |
| agent_io_contracts | blocked | — | Уточнить данные для обработки речи, контекст беседы и поведение при сбое. |
| security_safety | blocked | [Полномочия](contracts/resource-access.md), [AD-005](architecture/system-architecture.md#ad-005), [AD-011](architecture/system-architecture.md#ad-011) | Приняты вход через Telegram и SMS, [подтверждения родственников](architecture/system-architecture.md#ad-012), [отзыв сеансов и отдельный отсчёт 10 суток](architecture/system-architecture.md#ad-013). Открыты срок доступа к файлу и ограничения внешних сервисов. |
| deployment | blocked | [AD-014](architecture/system-architecture.md#ad-014) | Для webhook нужен доступный Telegram адрес HTTPS. Среда пилота ещё не выбрана. |
| risks | authoritative | [Инварианты](invariants.md), [пилот](prd.md#как-проверить-замысел) | Продуктовые риски V1. Технические меры предстоит выбрать в /spec-design. |
| open_questions | blocked | [Вопросы проектирования](#open-design-questions) | До принятия архитектурных решений. |

## Handoff To /prd-to-features
- Ready: yes
- Required reads: [Конституция](constitution.md), [продукт](product.md), [PRD V1](prd.md), [реестр спецификаций](spec-index.md), [словарь](glossary.md), [инварианты](invariants.md) и [основания декомпозиции](#decomposition-inputs).
- Stop conditions: повторно сверить основания при изменении границ V1, прав, жизненных циклов или критериев приёмки. При неясном продуктовом решении вернуть затронутый вопрос в `/write-prd`.

## Handoff To /spec-design
- Global Backbone Status: blocked до согласования оставшихся контрактов, хранения оригиналов и условий запуска.
- Downstream readiness: для планирования задач нужны принятая архитектура и [решение о Foundation](foundation.md).
- Backbone areas to revisit: [обработка речи и условия передачи семейных данных](#open-design-questions).
- Candidate specs: [реестр и возможные спецификации](spec-index.md#planned-specs).

## Global Backbone Status
- Status: blocked
- Planning Revision: 0
- Mode: pending
- Architecture artifact strategy: split-core-docs
- Notes: Приняты [AD-001–AD-014](architecture/system-architecture.md#architecture-spine). Открыты доставка SMS, обработка речи, хранение файлов, запуск и Foundation.
