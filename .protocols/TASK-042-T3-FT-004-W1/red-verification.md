# Red Verification — TASK-042-T3-FT-004-W1

## Semantic target
- REQ-004/026, FT-004-AC-001 (server slice) and AC-002: one shortest allowed directed path, uncertainty or absence, no unrelated family data, current participant/selection only.
- Accepted authorities: task card, approved plan revision 2, HTTP «Путь родства», resource access «Полномочия на действие», system graph, frontend «Выбор пары и путь», state guide and PostgreSQL isolation.

## Evidence and adversarial coverage
- Independent static examination of current W1 diff against e2b88fe; functional verifier runs separately. Examined actual UI logs: `frontend/kinship-final.log` (11/11), `frontend/playwright.log` (44/44), `frontend/vitest.log` (26/26) in task evidence directory. Browser tests use synthetic mock API; not actual backend proof.
- `backend/tree/kinship_path.go`: explicit read-only repeatable-read transaction; existing `ForTreeRead` and both endpoint membership checks precede search; all fact reads use returned member tree ID. `backend/tree/start_tree.sql` tree-scopes people, links and marriages. `backend/tree/tree_http.go` common response maps access denial to empty 403, no-store. Reviewed isolated DB fixture source; no successful runtime execution established.
- `backend/tree/kinship/path.go` BFS visits each eligible person once, filters extra biological edge to direct selected endpoints, stable destination IDs, current union preferred over prior union of same pair; former status, known/unknown gender and per-step uncertainty preserved. Unknown result has no path or role. Pure path and wire tests exercise these distinctions.
- `frontend/src/tree/useKinshipPath.ts`, `FamilyTree.vue`, `readFamily.ts`: pair identity includes tree/person, cancellation and generation guard suppress stale success and error; hide path on read denial/visibility change; re-read participant identity on return from invitation; retry errors distinct from genuine unknown. Browser logs establish these observable UI transitions with mocked response; they do not establish actual session/DB integration.

## Admitted findings
- none: no material break established by inspected static and available runtime evidence.

## Operator questions
- Do not treat incomplete DB evidence as semantic-pass. The required actual authorized PostgreSQL/HTTP test could not run: disposable cluster initdb passed but Unix socket creation failed with Operation not permitted even escalated (progress.md). Runtime membership enforcement and exact foreign-end response are not demonstrated against real PostgreSQL. Owner must obtain that evidence in authorized socket-capable environment and rerun independent verification, or explicitly accept the delivered W1 result and the concrete residual runtime access/response risk under tier-policy closure-authority. Acceptance does not turn this verdict into semantic-pass.

## Verdict
SEMANTIC_VERDICT: semantic-concern

## Owner handoff
- Report `.tasks/TASK-042-T3-FT-004-W1/TASK-042-T3-FT-004-W1-S-RED-VERIFY-final-report-docs-01.md`.
- Hold W1 and dependent W2 without actual evidence or explicit decision in accordance with tier-policy; no lifecycle mutation by reviewer.
