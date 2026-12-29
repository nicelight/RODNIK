# Проверка исполнителя
- go -C backend generate ./... PASS, generate-go.log.
- npm --prefix frontend run generate:api PASS, generate-api.log.
- npm --prefix frontend run build:stage PASS, build.log.
- go -C backend test -count=1 -v -run '^(TestInvitationRevokeHTTPFormat|TestModuleImportsFT001AC013|TestRegistrationAgeHTTP|TestOlderOnSide)$' ./... PASS; compiled all packages and selected four tests including new malformed GET/POST cases and X-Rodnik protection, non-pg.log.
- npm --prefix frontend run test:smoke -- --list PASS: listed 19 tests in 15 files; smoke-list.log. Listing only, not execution.
- PostgreSQL/Playwright full gates deferred, claim-specific RED not obtained; no independent verdict yet.
Evidence in .tasks/TASK-030-T3-FT-002-W2/.
