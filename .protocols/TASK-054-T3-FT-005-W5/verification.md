# Verification — TASK-054-T3-FT-005-W5

## Status
Pending independent full verification. This file organizes existing execution/QA evidence and unresolved checks; it is not itself a verifier run or a closure decision.

## Claim scope
FT-005-AC-001 (limited W5), manual portrait upload/replace/clear, immutable originals/receipts, revision/history, legacy thumbnail and invitation scope.

## Observed supporting evidence
[Executor progress](progress.md) records Go/sqlc/OpenAPI and TS generation, all packages compiled, signer/thumbnail and import-boundary unit checks. Specific PostgreSQL portrait fixture compiled and attempted but setup failed. Frontend executor reported diagnostic alternate-Chromium W5 scenario passed. No claim of a fully verified portrait or real direct transfer.

## Outstanding verification
Actual PostgreSQL migration/rollback/history/replace/clear/stale confirmation/revocation and cleanup are pending; real S3 compatibility and browser direct S3, expiry, cold phone remain pending; pinned Chromium gate pending. Baseline inspection is not an executed behavioral RED.

Shared environment constraints are documented in [W1 QA](../TASK-044-T3-FT-005-W1/qa-read-w1.md): isolated PostgreSQL could not create Unix-domain sockets (Operation not permitted); pinned Chromium CDN download returned HTTP 403. W4/W5 local S3 harness requires an explicitly configured isolated test endpoint. None of these constraints waive mandatory gates.

## Required final-snapshot gates
- [ ] `go -C backend generate ./...` — required
- [ ] `npm --prefix frontend run generate:api` — required
- [ ] `go -C backend test -count=1 ./...` — required
- [ ] `npm --prefix frontend run build:stage` — required
- [ ] `cd frontend && npx vitest run src` — required
- [ ] `cd frontend && npx playwright test frontend-state.spec.ts profile-portrait.spec.ts preview-invitation.spec.ts kinship-path.spec.ts --reporter=list` — required
- [ ] `npm --prefix frontend run build` — required

Checkmarks intentionally unset: these gates are not independently confirmed on one final integrated snapshot here. For per-executor successes see the linked evidence. No fabricated RED/GREEN, formal functional/semantic verdict, or operator acceptance.
