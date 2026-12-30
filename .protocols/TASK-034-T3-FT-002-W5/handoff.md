# Handoff TASK-034
Manual implementation ready, status planned, no push. Database migration 00010 and exact admin DTO implemented. 035 can add nullable phone/message pair columns to invitation_issues and populate these DTO fields from same filtered SQL projection; no feedback key/hash exposed. UI component InvitationIssues.vue shows Telegram or no contact; extend with phone copy/message only at 035.

On suitable local Unix-socket machine:
- go -C backend test -count=1 -run '^TestInvitationIssueJournalFT002AC012$' -v ./access
- npm --prefix frontend run build:stage; (cd frontend && npx playwright test admin-invitation-issues.spec.ts --reporter=list)
- final branch gates: go -C backend generate ./...; npm --prefix frontend run generate:api; go -C backend test -count=1 ./...; npm --prefix frontend run build:stage; npm --prefix frontend run test:smoke.
- Before full gate fix two existing 030/032 format-fixture failures caused by journal requirement added in 033; no change to integration isolation or weakening of production journal.
- Verify exact rows/pagination/tie/time boundaries, explicit known/unknown contacts, no real Telegram send, username only from signed data, cross-env/user/revoked denial. Independent /verify and /red-verify required for closure.

## Попытка 1 · актуальная передача

TASK-034 в работе. [Исправление и прогоны](progress.md#попытка-1--ft-002-ac-012) завершены. Для этой правки повторены сборка stage, целевые Go и обе ширины Playwright. Генерацию, полный Go и полный smoke заново не запускали. [Исходный общий прогон](../../.tasks/FT-002/final-local-checks/summary.md) предшествует правке. Далее /verify TASK-034-T3-FT-002-W5 для независимой проверки AC-012, затем /red-verify.
