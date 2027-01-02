# Plan — TASK-045-T3-FT-005-W3

1. Add prospective HTTP integration test for stable records in five sections, scoped IDs, ordering, history, URL rejection, no-op and conflict.
2. Use migration 00018 for independent card-owned records (server-generated ID, kind, position, payload), extend same scoped profile GET/PATCH and W2 date validator. Validate explicit operations and permutation before commit; use one card lock/revision and W2 ledger with per-record and per-section order keys.
3. Unit-test pure operation planning and URL/period checks; implement frontend W3 after backend contract (separate owner).
4. Run native generation, Go/SQL, typecheck, stage/prod builds, Vitest and browser acceptance where environment permits. Keep task open for unavailable mandatory checks.
