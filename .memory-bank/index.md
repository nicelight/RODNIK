---
description: Главная карта знаний проекта (table of contents) для агентов.
status: active
---
# Memory Bank Index

## Навигация

- [Состояния фронтенда](guides/frontend-state.md) — доступ, черновики, запоздавшие ответы, [проверка переходов](guides/frontend-state.md#проверка-переходов) и [координаты холста](architecture/frontend-architecture.md#координаты-холста).
- [Конституция RODNIK](constitution.md) — сохранность данных, KISS, допустимые ошибки, самостоятельность агентов и критерии готовности.
- [Дизайн RODNIK](guides/design.md) — дерево жизни, [тестовые страницы и сохранённый выбор](guides/design.md#как-выбрать-оформление), [карточка человека](guides/design.md#эскиз-карточки-человека), [личный таймлайн](guides/design.md#личный-таймлайн), [цвет и шрифт](guides/design.md#цвет-и-шрифт), навигация и золотое сечение.
- [.memory-bank/mbb/index.md](mbb/index.md): Правила ведения Memory Bank (MBB).
- [.memory-bank/roles/orchestrator.md](roles/orchestrator.md): Orchestrator role contract.
- [.memory-bank/roles/executor.md](roles/executor.md): Executor role contract.
- [.memory-bank/roles/judge.md](roles/judge.md): Judge supervisory role contract.
- [Продуктовое интервью RODNIK](analysis/index.md) — итоги интервью по V1 и вопросы к V2.
- [RODNIK V1](product.md) — семейное дерево и архив. [PRD V1](prd.md) — [первый вход](prd.md#первый-вход), [карточка](prd.md#карточка-человека), [фотографии и видео](prd.md#фотографии-и-видео), [предложения для личной истории](prd.md#предложение-для-личного-таймлайна), [карточка ребёнка](prd.md#карточка-ребёнка), [история изменений](prd.md#история-изменений), [хроника](prd.md#семейная-хроника), [доступ](prd.md#доступ-к-семейному-архиву), [чаты](prd.md#чаты), [интервью](prd.md#интервью-в-карточке-события) и [границы запуска](prd.md#границы-первой-версии).
- [RODNIK V2](product_v2.md) — развитие дерева и архива. [PRD V2](prd_v2.md) — [архив сообщений](prd_v2.md#архив-сообщений), [восстановление карточки](prd_v2.md#восстановление-карточки), [документы и фотографии](prd_v2.md#документы-и-фотографии), [разбиение интервью](prd_v2.md#разбиение-интервью-на-события), [объединение деревьев](prd_v2.md#поиск-карточек-и-объединение-деревьев), [послания](prd_v2.md#послания-потомкам) и [серые списки](prd_v2.md#персональные-серые-списки).
- [Глобальный род мира](prd_v2.md#глобальный-род-мира) — [EP-007 и функции FT-030–034](epics/EP-007-world-tree.md#функции), [требования](requirements.md#глобальный-род-мира) и [проверки](requirements.md#проверки-глобального-рода-мира). Версия выпуска открыта.
- [Требования V1](requirements.md) — [общие условия приёмки](requirements.md#общие-условия-приёмки), [границы запуска](requirements.md#out-of-scope) и [связь требований с проверками](requirements.md#traceability-rtm).
- [Эпики V1](epics/) — [дерево и родство](epics/EP-001-family-tree.md), [карточки и архив](epics/EP-002-personal-archive.md), [управление карточкой](epics/EP-003-card-stewardship.md), [события и хроника](epics/EP-004-family-events.md), [интервью](epics/EP-005-voice-interviews.md), [переписка](epics/EP-006-family-conversations.md).
- [Функции V1](features/) — ожидаемый результат для семьи, критерии приёмки и способы проверки, включая [смену номера для входа](features/FT-025-phone-number-change.md), [подключение Telegram](features/FT-026-telegram-account-linking.md) и [привязку номера после регистрации в Mini App](features/FT-027-login-without-telegram.md). Для [иностранного аккаунта](features/FT-028-foreign-account-registration.md) действуют отдельные условия входа.
- Для необязательных примеров поведения в JSON предусмотрен каталог `behavior-specs/`. Ссылки на примеры указывают в описаниях функций и в `source_artifacts` задач.
- [.memory-bank/tasks/index.json](tasks/index.json): Authoritative JSON task record index.
- [.memory-bank/schemas/task.schema.json](schemas/task.schema.json): JSON schema for task records.
- [.memory-bank/workflows/index.md](workflows/index.md): Workflow router and shared SDD/execution policies.
- [Изменения Memory Bank](changelog.md) — основные изменения правил и возможностей проекта.

- [.memory-bank/spec-index.md](spec-index.md): Pure SDD spec registry and planned-spec index.
- [Основания декомпозиции V1](spec-backbone.md#decomposition-inputs) — [сценарии пилота](prd.md#как-проверить-замысел), [вопросы проектирования](spec-backbone.md#open-design-questions) и [готовность архитектуры](spec-backbone.md#global-backbone-status).
- [Сервер stage](runbooks/stage-server.md) — вход, ручной деплой и откат приложения на sergprod, [настройка входа тестовых семей](runbooks/stage-server.md#тестовые-семьи).
- [Foundation](foundation.md) — локальная проверка Vue, Go и PostgreSQL и выкладка на stage перед первой функцией. [REQ-000](requirements.md#req-000), [FT-000](features/FT-000-foundation.md) и [план приёмки](tasks/plans/IMPL-FT-000.md).
- [Словарь RODNIK](glossary.md) — [шарик и сдвоенная аватарка](glossary.md#люди-и-родство), родство, события и архив, беседы и переписка.
- [Аватарки человека и семьи](prd.md#аватарки-человека-и-семьи) — [портрет в карточке](domains/family-tree.md#портрет-человека) и [личный выбор участника](features/FT-015-shared-event-album.md#ft-015-ac-004).
- [Центральная аватарка](prd.md#центральная-аватарка) — [дерево](features/FT-001-first-family-tree.md#ft-001-ac-008), [таймлайн](features/FT-013-personal-timeline.md#ft-013-ac-004) и [примеры композиции](guides/design.md#сдвоенная-аватарка).
- [FT-001 · Первое дерево и поиск родных](features/FT-001-first-family-tree.md) — [план](tasks/plans/IMPL-FT-001.md), [результаты проверки](features/FT-001-first-family-tree.md#semantic-verification), [поиск родных](architecture/frontend-architecture.md#поиск-родных) и [админка](prd.md#админка). [Данные доступа](domains/account-access.md), [карточки и связи](domains/family-tree.md), [операции сайта](contracts/http-api.md#семейное-дерево).
- [FT-002 · Приглашение в готовую карточку](features/FT-002-tree-invitation.md) — [план](tasks/plans/IMPL-FT-002.md), [вопрос о родстве](prd.md#приглашение-в-дерево), [проблемы с приглашениями](prd.md#проблемы-с-приглашениями), [журнал в админке](contracts/http-api.md#журнал-приглашений) и [обращение разработчикам](contracts/http-api.md#обращение-разработчикам).
- [FT-003 · Семейные связи и браки](features/FT-003-family-relationships.md) — [план](tasks/plans/IMPL-FT-003.md), [родительские связи и браки](domains/family-tree.md#родительские-связи-и-браки).
- [FT-004 · Объяснение родства](features/FT-004-kinship-path.md) — [план](tasks/plans/IMPL-FT-004.md), [путь и контракт](contracts/http-api.md#путь-родства), [выбор пары](architecture/frontend-architecture.md#выбор-пары-и-путь).
- [FT-005 · Карточка человека](features/FT-005-person-profile.md) — [план](tasks/plans/IMPL-FT-005.md), [данные](domains/family-tree.md#содержимое-карточки), [самостоятельный экран](architecture/frontend-architecture.md#самостоятельная-карточка).
- [FT-029 · Управление сеансами](features/FT-029-session-duration.md) — [план](tasks/plans/IMPL-FT-029.md), [серверные сеансы](contracts/resource-access.md#серверные-сеансы), [API настроек](contracts/http-api.md#управление-сеансами).
- [FT-035 · Настройки пользователя](features/FT-035-user-settings.md) — [аккаунт и интерфейс](prd.md#настройки-пользователя), [окно и проверка быстродействия](architecture/frontend-architecture.md#настройки-пользователя), [выбор оттенка](guides/design.md#цвет-и-шрифт).
- [Управление семейным деревом](prd.md#управление-деревом) — [масштаб и перетаскивание в FT-001](features/FT-001-first-family-tree.md#ft-001-ac-005), [возврат шарика](features/FT-001-first-family-tree.md#ft-001-ac-007), [выделение группы](features/FT-001-first-family-tree.md#ft-001-ac-009), [перенос и возврат группы](features/FT-001-first-family-tree.md#ft-001-ac-011), [линии родства](guides/design.md#линии-родства) и [поведение на клиенте](architecture/frontend-architecture.md#управление-деревом).
- [Инварианты V1](invariants.md) — сохранность истории, авторство, права на правку и доступ к материалам.
- [Архитектура RODNIK](architecture/system-architecture.md) — [бэкенд на Go](architecture/system-architecture.md#ad-004), [PostgreSQL и доступ к данным](architecture/system-architecture.md#ad-007), [граф родства](architecture/system-architecture.md#граф-родства), [пять модулей](contracts/boundary-map.md#modules), [совместные операции](architecture/system-architecture.md#ad-006), [удаление аккаунта](contracts/boundary-map.md#удаление-аккаунта) и [проверка удобства для агента](architecture/system-architecture.md#как-проверить-удобство-для-агента).
- [Фронтенд на Vue 3](architecture/frontend-architecture.md) — [стек](architecture/frontend-architecture.md#стек), [Telegram Mini App](architecture/frontend-architecture.md#telegram-mini-app), [организация кода](architecture/frontend-architecture.md#организация-кода), [типовые решения с примерами кода и тестами](architecture/frontend-architecture.md#типовые-решения) и [состояние редактора](architecture/frontend-architecture.md#редактирование-карточки).
- [Общий HTTP API сайта и Mini App](contracts/http-api.md) — [генерация типов для Go и Vue](contracts/http-api.md#контракт-go-и-vue), [обработчики net/http](contracts/http-api.md#обработчики-go), [частичная правка карточки](contracts/http-api.md#правка-карточки) и [конфликты при одобрении](contracts/http-api.md#отправка-и-одобрение).
- [Полномочия и доступ](contracts/resource-access.md) — [вход через Telegram без номера](contracts/resource-access.md#вход-на-сайте-без-номера), [последующий этап с +992](contracts/resource-access.md#вход-в-rodnik), [регистрация без таджикского номера](architecture/frontend-architecture.md#регистрация-без-таджикского-номера), [первая привязка Telegram](contracts/resource-access.md#привязка-telegram), [подсказка при несовпадении номеров](architecture/frontend-architecture.md#первый-вход-через-telegram), [смена номера](contracts/resource-access.md#смена-номера), [серверные сеансы](contracts/resource-access.md#серверные-сеансы), [бессрочный вход и завершение остальных сеансов](features/FT-029-session-duration.md) и серверные проверки для приглашений, материалов и обсуждений.
- [Telegram-бот](contracts/telegram-bot.md) — приём сообщений, выбор беседы и восстановление после сбоя.
- [OpenAI API](contracts/voice-processing.md) — распознавание голоса, подписи и вопросы в пределах одной беседы.
- [Файлы семейного архива](contracts/archive-files.md) — прямая загрузка в S3, проверка оригинала и [ссылки на чтение](contracts/resource-access.md#выдача-файла).
- [Повтор голосового ответа](contracts/boundary-map.md#повтор-голосового-ответа) и [очистка файлов](contracts/boundary-map.md#очистка-файлов) — действия после потери подтверждения или сбоя.
- [.memory-bank/guides/](guides/): Valid HOW docs для использования, запуска и troubleshooting.
- [.memory-bank/adrs/](adrs/): ADR решения.

- [.memory-bank/contracts/](contracts/): Контракты и boundary specs (prefer when present).
- [.memory-bank/contracts/boundary-map.md](contracts/boundary-map.md): Canonical accepted module/change-unit dependency graph and boundary contracts.
- [Планируемые спецификации](spec-index.md#planned-specs) — модели и хранение данных в `domains/`, жизненные циклы в `states/`, эксплуатационные инструкции в `runbooks/`.
- [.memory-bank/testing/index.md](testing/index.md): Router for testing documentation.
- [Проверки PostgreSQL](testing/postgresql-integration.md) — изоляция базы и сверка семейных данных после миграций и сбоев.
- [.memory-bank/skills/index.md](skills/index.md): Skill registry.
