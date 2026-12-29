# Проверка исполнителя
- go -C backend generate ./... PASS, generate-go.log.
- npm --prefix frontend run generate:api PASS, generate-api.log.
- npm --prefix frontend run build:stage PASS, build.log.
- go -C backend test -count=1 -v -run '^(TestAcceptInvitationHTTPFormat|TestInvitationAcceptanceAge|TestInvitationRevokeHTTPFormat|TestModuleImportsFT001AC013|TestRegistrationAgeHTTP|TestOlderOnSide)$' ./... PASS; compiled all Go packages, six tests executed, non-pg.log.
- npm --prefix frontend run test:smoke -- --list PASS, 23 tests in 17 files, both accept profiles; smoke-list.log. Discovery only.
- Full PostgreSQL and Playwright gates NOT RUN due known restriction; age calendar boundary has non-PG test on fixed time and HTTP integration fixture on current date, not yet executed.
- No claim-specific RED/GREEN execution and no independent verdict. Artifact files under .tasks/TASK-032-T3-FT-002-W3/.
