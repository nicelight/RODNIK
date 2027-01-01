---
description: Pure SDD spec registry and planned-spec index.
status: active
last_updated: 2027-01-01
source_of_truth:
  - .memory-bank/spec-index.md
---
# SDD Spec Index

## Purpose
- Keep a concise registry of existing and planned SDD specs.
- Read this index before creating new specs or doing serious design-pressure work.
- Keep readiness, open design questions, backbone status, and routing handoffs in [.memory-bank/spec-backbone.md](spec-backbone.md).
- Feature `spec_design_status` lives in feature frontmatter, not in this index.
- `/spec-design` routes below mean initial backbone creation; accepted
  backbone/shared-contract changes use `/spec-redesign`.

## Spec Registry
| Type | Path | Status | Scope | Change route |
|---|---|---|---|---|
| governance | [.memory-bank/constitution.md](constitution.md) | active | Top governing policy. | /constitution |
| architecture | [.memory-bank/architecture/system-architecture.md](architecture/system-architecture.md) | active | Архитектура V1, Go, PostgreSQL, граф родства и сквозные операции. | /spec-design |
| architecture | [.memory-bank/architecture/frontend-architecture.md](architecture/frontend-architecture.md) | active | Общий клиент Vue 3 для сайта и Telegram Mini App, настройки пользователя, вертикальные срезы, владение состоянием и проверки. | /spec-design |
| guide | [.memory-bank/guides/design.md](guides/design.md) | active | Образ дерева жизни, выбор оформления, навигация, пропорции и доступность. | Project design decisions |
| guide | [.memory-bank/guides/frontend-state.md](guides/frontend-state.md) | active | Владение состоянием UI, доступ, черновики, асинхронные операции и проверка переходов. | Project frontend decisions |
| invariants | [.memory-bank/invariants.md](invariants.md) | active | Сохранность истории, родство, права на правку и доступ в V1. | /spec-init or initial /spec-design, post-acceptance /spec-redesign |
| glossary | [.memory-bank/glossary.md](glossary.md) | active | Люди и родство, события и архив, беседы и переписка в V1. | /spec-init or initial /spec-design, post-acceptance /spec-redesign |
| foundation | [.memory-bank/foundation.md](foundation.md) | active | Сквозная проверка Vue, Go и PostgreSQL до первой функции. | /spec-design |
| data | [.memory-bank/domains/account-access.md](domains/account-access.md) | active | Данные входа, срока и отзыва сеанса, оформления пользователя, членства, приглашений, журнала проблем, служебных записей и активности. | /feature-to-tasks |
| data | [.memory-bank/domains/family-tree.md](domains/family-tree.md) | active | Хранение карточек и связей, содержание карточки, повторяемые сведения, фотографии и история правок. | /feature-to-tasks |
| contract | [.memory-bank/contracts/boundary-map.md](contracts/boundary-map.md) | active | Владельцы данных, разрешённые вызовы и взаимодействие пяти модулей при удалении аккаунта. | /spec-design |
| contract | [.memory-bank/contracts/http-api.md](contracts/http-api.md) | active | HTTP API сайта и Mini App, сеансы, оформление пользователя, дерево, маячки, админка, ссылки приглашений, генерация из OpenAPI, путь родства, полная карточка, фото и управление сеансами. | /spec-design |
| contract | [.memory-bank/contracts/telegram-bot.md](contracts/telegram-bot.md) | active | Webhook Telegram, выбор беседы, приём голоса и доставка напоминаний. | /spec-design |
| contract | [.memory-bank/contracts/voice-processing.md](contracts/voice-processing.md) | active | OpenAI API для распознавания речи, подписей и вопросов интервью. | /spec-design |
| contract | [.memory-bank/contracts/archive-files.md](contracts/archive-files.md) | active | Прямая загрузка в закрытое хранилище S3, проверка оригинала, повтор и очистка. | /spec-design |
| contract | [.memory-bank/contracts/resource-access.md](contracts/resource-access.md) | active | Служебный доступ, тестовый вход на stage, Telegram без номера, вход по номеру +992, иностранный аккаунт, привязка Telegram, доступ при его утрате, смена номера, серверные сеансы, полномочия по приглашениям, доступ к материалам события и выдача файлов. | /spec-design |
| runbook | [.memory-bank/runbooks/stage-server.md](runbooks/stage-server.md) | active | Ручной деплой и откат приложения, настройка входа тестовых семей на stage. | /foundation-to-tasks |
| testing | [.memory-bank/testing/strategy.md](testing/strategy.md) | active | Framework baseline testing policy. | explicit project-level user decision |
| testing | [.memory-bank/testing/postgresql-integration.md](testing/postgresql-integration.md) | active | Изолированный PostgreSQL, проверка миграций, повторов и отката удаления. | /spec-design |

## Planned Specs
| Area | Expected path | Needed by | Notes |
|---|---|---|---|
| user_scenarios | .memory-bank/user-scenarios.md | /spec-design | Отдельный документ нужен только для сценариев за пределами [пилота V1](prd.md#как-проверить-замысел), влияющих на проектирование. |
| core_domain | .memory-bank/domains/core-domain.md | /spec-design | При необходимости описать общую модель подробнее [словаря V1](glossary.md). |
| lifecycle_hints | .memory-bank/states/lifecycle-map.md | /spec-design | Для общих переходов, если потребуется детализация сверх правил [PRD V1](prd.md). |
| interface_contract_specs | .memory-bank/contracts/*, .memory-bank/testing/*, and .memory-bank/runbooks/* | /spec-design, /foundation-to-tasks, /feature-to-tasks | Generate/update Interface Specification and only applicable Component/API/Event/Data contracts, protocol/agent/tool I/O, boundary compatibility, evidence/redaction, safety/security, testing, runbook, or verification contracts. Data Contract defines payloads crossing a boundary. |
| data_specs | .memory-bank/domains/* and .memory-bank/states/* | /spec-design, /feature-to-tasks | Generate/update Data Specification for internal models, DB schemas, storage/persistence/migrations, internal data formats, validation/serialization rules, lifecycle, retention, seed, or runtime data paths. |
| foundation_substrate_specs | .memory-bank/architecture/*, .memory-bank/contracts/*, .memory-bank/domains/*, .memory-bank/states/*, .memory-bank/testing/*, .memory-bank/runbooks/* | /foundation-to-tasks | Apply Architecture, Interfaces/Contracts, and Data lenses to the walking-skeleton proof path. Generate only applicable subject-based substrate contracts/specs. Product-level detail reuses or extends those paths later. |
| subject_feature_concerns | .memory-bank/contracts/*, .memory-bank/domains/*, .memory-bank/states/*, .memory-bank/testing/*, .memory-bank/runbooks/*, or .memory-bank/guides/* | /feature-to-tasks | Discover existing canonical specs first; create only missing subject-based concerns and link exact paths from features/tasks. |

## Broken / Missing Links
- В реестре нет известных разорванных ссылок.

## Update Rules
- Keep this file as index/registry only: types, canonical paths, statuses,
  scopes, change routes, and broken links.
- Canonical identity is the path. Do not add a separate spec key, feature owner,
  `used_by`, or reverse-usage copy; derive usage from feature/task links.
- Do not add global backbone status, backbone matrices, feature status maps, long hard rules, or open design question dumps here.
- Use [.memory-bank/spec-backbone.md](spec-backbone.md) for pre-PRD readiness, decomposition inputs, global backbone status, matrix, and handoffs.
- Use linked specs or ADRs for detailed decisions, rationale, contracts, state transitions, schemas, invariants, and testing rules.
