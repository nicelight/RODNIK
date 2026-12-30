# Handoff TASK-032
Manual implementation prepared; task status planned because strict lifecycle dependencies not closed. No push.
On ordinary-user local machine with Unix-domain sockets allowed, Go >=1.24, sqlc 1.30.0, PostgreSQL initdb/pg_ctl/psql, Node/npm, Chromium:
- go -C backend test -count=1 -run '^TestAcceptInvitationFT002$' -v ./cmd/rodnik
- npm --prefix frontend run build:stage; (cd frontend && npx playwright test accept-invitation.spec.ts --reporter=list)
- final branch gates once: go -C backend generate ./...; npm --prefix frontend run generate:api; go -C backend test -count=1 ./...; npm --prefix frontend run build:stage; npm --prefix frontend run test:smoke.
Check exact single winner/state, rights, rollback, no new card/change to existing card until explicit owner edit, no invitation spent on age/purpose/other member denial, repeat used refusal and lost response recovery without resubmission. Preserve actual evidence, then independent /verify and /red-verify. Do not close before owner disposition.
Deferred cross-feature proof: FT-005 full photos, FT-009 full history and FT-018 guest interviews not implemented; target fixture snapshot does not prove those full features.
For TASK-033: Access owns failure recording independent of rolled-back action; current typed access.ErrAlreadyMember/ErrTreeAccess distinguish broad public response only. Detailed reason needs task-033's own internal classifications while preserving public behavior and no secret logging.
