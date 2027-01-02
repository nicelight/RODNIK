# Verification — TASK-044-T3-FT-005-W1

## Status
Pending independent full verification. This file organizes existing execution/QA evidence and unresolved checks; it is not itself a verifier run or a closure decision.

## Claim scope
FT-005-AC-001 (limited W1), scoped full card read, prior name editor, address, navigation/session changes, revision and context retention.

## Observed supporting evidence
[QA-read evidence](qa-read-w1.md) distinguishes baseline checks from W1 executor checks. W1 backend Go/sqlc and frontend API generation succeeded. Executor Go gate attempted; non-DB root/tree/kinship checks passed, PostgreSQL tests stopped before behavioral assertions. W1 frontend stage/prod and Vitest were reported successful on the W1 snapshot (27 tests). Alternative Chromium diagnosed direct address and a computed-parameter opening defect, subsequently corrected; final alternative-browser suite reportedly passed direct W1 navigation. This is supporting evidence only.

## Outstanding verification
The W1 QA note explicitly lists unresolved regression proofs (Back/Esc/Telegram Back, settings, context/viewport, foreign/missing direct address, revision races, confirmed late writes, failed reconciliation). Full mandatory browser regression with pinned Chromium and PostgreSQL scope/legacy PATCH tests remains pending. Baseline/prospective HTTP setup failure is not claim RED.

Shared environment constraints are documented in [W1 QA](../TASK-044-T3-FT-005-W1/qa-read-w1.md): isolated PostgreSQL could not create Unix-domain sockets (Operation not permitted); pinned Chromium CDN download returned HTTP 403. W4/W5 local S3 harness requires an explicitly configured isolated test endpoint. None of these constraints waive mandatory gates.

## Required final-snapshot gates
- [ ] `go -C backend generate ./...` — required
- [ ] `npm --prefix frontend run generate:api` — required
- [ ] `go -C backend test -count=1 ./...` — required
- [ ] `npm --prefix frontend run build:stage` — required
- [ ] `cd frontend && npx vitest run src` — required
- [ ] `cd frontend && npx playwright test frontend-state.spec.ts person-profile.spec.ts person-name.spec.ts relative-search.spec.ts kinship-path.spec.ts tree-selection.spec.ts tree-zoom.spec.ts portrait-drag.spec.ts user-settings.spec.ts invite-relative.spec.ts --reporter=list` — required
- [ ] `npm --prefix frontend run build` — required

Checkmarks intentionally unset: these gates are not independently confirmed on one final integrated snapshot here. For per-executor successes see the linked evidence. No fabricated RED/GREEN, formal functional/semantic verdict, or operator acceptance.
