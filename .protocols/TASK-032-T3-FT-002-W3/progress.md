# Ход
- Manual implementation on b9829a4, prerequisites 030/031 code ready, lifecycle pending; no readiness bypass, task remains planned.
- POST /api/tree/invitations/accept only token, current session required, 200 treeId/cardId, 409 already_member, 400/401/403/503 according to contract. Same HTTP parser/CSRF rules, generated Go and TypeScript.
- Tree owns transaction. Access locks receiver account+session (same LockFounder as independent start), resolves active purpose=tree invitation by digest and locks row (same row as revoke); Tree locks current exact card and reads person_id and birth_date, then Access re-resolves current rights/state/target, checks occupancy after card lock and age >=14 (NULL allowed), writes membership+binding+used. Commit or rollback together. No changes to card data/history, no new card, access ownership preserved.
- Same-token race serialized invitation; distinct links to same card serialized card lock and binding uniqueness; start race serialized receiver account; revoke race serialized invitation. No new schema or external services.
- UI explicit “Это я” and disabled while waiting. On ambiguous network/503 response, reads ordinary GET /api/tree; if membership exists opens existing tree, if absent prompts reopen, if read fails retries only membership read. No automatic accept replay. Current session change/close unmounts/discards token; no stale exposed preview.
- Tests prepared: actual Go route and isolated PostgreSQL with filled and new target, prior editor/owner, same-token/different-link races, existing member refusal then free user, start race, age changed after preview, unknown date, wrong purpose, revoke both orders and race, rollback forced after membership and binding. Non-PG age and strict HTTP form tests passed. Playwright mobile new registration + dropped accept response, wide existing account + normal response, restart and persisted card snapshot, repeat refusal. No real tokens, contacts, production DB or deploy.
- Actual RED/GREEN and PG/browser integration deferred under owner-approved known AF_UNIX restriction; no fabricated acceptance. FT-005 full photo handling, FT-009 full history and FT-018 guest interview cross-feature proof remain unverified (fixtures are not a substitute).

## Фактическая приёмка · 2026-12-30

- accepted claim locator(s): FT-002-AC-001, FT-002-AC-004, FT-002-AC-007, FT-002-AC-008, FT-002-AC-009, FT-002-AC-010. [Критерии FT-002](../../.memory-bank/features/FT-002-tree-invitation.md#acceptance-criteria)
- accepted alternative proof: Сравнение исходов принятия и отказа на итоговой реализации. [Согласованный порядок приёмки](../FT-002/plan.md#решение-владельца-2026-12-29)
- GREEN observation and evidence: Go/PostgreSQL, оба порядка фиксации на двух соединениях и два сценария Chromium. [Протокол проверки](verification.md#независимая-проверка--2026-12-30)

- **FT-002-AC-001** — после регистрации и из существующего аккаунта получена прежняя карточка. Поля, связи, история и авторство сохранились. Имя изменил только новый владелец. Сбой до фиксации откатил членство и привязку, ссылка осталась активной.
- **FT-002-AC-004** — предпросмотр в двух сеансах сохранил ссылку активной. Карточку получил подтвердивший второй аккаунт. В гонке одной ссылки ровно один аккаунт получил членство и привязку.
- **FT-002-AC-007** — аккаунт с деревом получил 409, свободный затем принял ту же ссылку. Снимки обеих семей совпали. Гонка двух ссылок дала одного владельца, гонка с началом дерева — одно членство.
- **FT-002-AC-008** — за день до 14-летия получен 403 без новых прав и погашения ссылки. В день 14-летия и при отсутствии даты принятие прошло.
- **FT-002-AC-009** — токен интервью дал 403 с сеансом и 401 без сеанса на просмотре и принятии. Новых прав не возникло, ссылка интервью осталась активной.
- **FT-002-AC-010** — оба порядка подтверждены на двух соединениях. Принятие первым дало `used` и одну пару членство/привязка. Отзыв первым дал `revoked` без обеих записей. Другой аккаунт получил 403 в обоих случаях. Потеря ответа восстановилась чтением дерева после одного POST принятия.

[Итоговый отчёт](../../.tasks/TASK-032-T3-FT-002-W3/TASK-032-T3-FT-002-W3-S-VERIFY-final-report-docs-01.md)
