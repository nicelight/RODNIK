# Handoff TASK-032
Manual implementation prepared; task status planned because strict lifecycle dependencies not closed. No push.
On ordinary-user local machine with Unix-domain sockets allowed, Go >=1.24, sqlc 1.30.0, PostgreSQL initdb/pg_ctl/psql, Node/npm, Chromium:
- go -C backend test -count=1 -run '^TestAcceptInvitationFT002$' -v ./cmd/rodnik
- npm --prefix frontend run build:stage; (cd frontend && npx playwright test accept-invitation.spec.ts --reporter=list)
- final branch gates once: go -C backend generate ./...; npm --prefix frontend run generate:api; go -C backend test -count=1 ./...; npm --prefix frontend run build:stage; npm --prefix frontend run test:smoke.
Check exact single winner/state, rights, rollback, no new card/change to existing card until explicit owner edit, no invitation spent on age/purpose/other member denial, repeat used refusal and lost response recovery without resubmission. Preserve actual evidence, then independent /verify and /red-verify. Do not close before owner disposition.
Deferred cross-feature proof: FT-005 full photos, FT-009 full history and FT-018 guest interviews not implemented; target fixture snapshot does not prove those full features.
For TASK-033: Access owns failure recording independent of rolled-back action; current typed access.ErrAlreadyMember/ErrTreeAccess distinguish broad public response only. Detailed reason needs task-033's own internal classifications while preserving public behavior and no secret logging.

## Вход `/exe` · попытка 1

`/exe TASK-032-T3-FT-002-W3` принял ручную реализацию по [плану FT-002](../FT-002/plan.md#решение-владельца-2026-12-29). TASK-015, TASK-030 и TASK-031 закрыты, ревизия планирования 2, карточка переведена `ready → in_progress`. Изменения на этом этапе ограничены карточкой и протоколом. Исторического RED нет. Передано в независимый `/verify TASK-032-T3-FT-002-W3` для сверки общего локального прогона и обоих порядков фиксации отзыва и принятия.
