# Handoff TASK-030

## Входной handoff для /verify

Scheduler перевёл [карточку](../../.memory-bank/tasks/TASK-030-T3-FT-002-W2.task.json) в `ready` после закрытия TASK-029. `/exe` зафиксировал [попытку 1](context.md#execution-attempt) и переход `ready -> in_progress`. Ручная реализация была разрешена [владельцем](../FT-002/plan.md#решение-владельца-2026-12-29). В плане она записана как `b1de89f`; в доступной истории исходный коммит TASK-030 — `da3c5c3`. Текущая передача ограничена протоколом и карточкой, авторство реализации остаётся за прежним исполнителем. [Ход работы](progress.md)

- Проверить FT-002-AC-002 по прямым SDD из карточки. После нового сеанса и повторного открытия карточки показываются только свои действующие ID. Чужой участник, завершённый сеанс и использованная запись получают отказ. Успешный отзыв меняет состояние только своей ссылки, обе семьи сохраняют состав, владельцев и карточки.
- Основа для независимой сверки — [общий локальный прогон](../../.tasks/FT-002/final-local-checks/summary.md) с журналами Go/PostgreSQL и обоих профилей `revoke-invitation.spec.ts`. Сопоставить утверждения сценариев и релевантный diff после исправления копирования TASK-029. Указанные ниже команды сохраняются как маршрут воспроизведения при существенном пробеле.
- Старые журналы относятся к ручной реализации. Исторический RED отсутствует и отменён для повтора решением владельца. Проверки только в одноразовой локальной среде с вымышленными данными. Приём приглашения относится к TASK-032, журнал — к TASK-033.
- Следующее действие этой передачи — независимый `/verify TASK-030-T3-FT-002-W2`. Закрытие карточки и checkpoint принадлежат родителю.

## Исторический handoff ручной реализации

Manual implementation ready, status planned (strict preflight cannot pass since TASK-029 in_progress; no lifecycle fabrication). Owner separately authorized continuing development with pending local checks.
On machine with PostgreSQL Unix socket access and tools in PATH (Go>=1.24, sqlc 1.30.0, Node/npm, Playwright Chromium):
1. go -C backend test -count=1 -run '^TestRevokeInvitationFT002AC002$' -v ./cmd/rodnik
2. npm --prefix frontend run build:stage; (cd frontend && npx playwright test revoke-invitation.spec.ts --reporter=list)
3. go -C backend generate ./...; npm --prefix frontend run generate:api; go -C backend test -count=1 ./...; npm --prefix frontend run build:stage; npm --prefix frontend run test:smoke
4. Independent /verify TASK-030-T3-FT-002-W2 and /red-verify after actual evidence, owner resolves lifecycle.
Expected own list only, foreign sender and used/interview/revoked refusal, logout 401, persists after Go restart, both family snapshots unchanged; UI mobile and wide; no token/secret in evidence.
TASK-032 acceptance must serialize on same invitation row and state checks, atomic commit of bind/membership/used. TASK-033 journal remains separate. No push.

## Попытка 2 · передача в /verify

[Исправление и результаты](progress.md#попытка-2--ft-002-ac-002) по [замечанию Sol](red-verification.md#существенное-замечание). На 1440×900 третья ссылка снова стала второй. Выбор по номеру из сообщения отозвал именно её. Полный smoke не повторялся. Карточка in_progress. Следующий шаг — независимый `/verify TASK-030-T3-FT-002-W2`, после функциональной проверки — повторный `/red-verify TASK-030-T3-FT-002-W2` с несколькими ссылками.
