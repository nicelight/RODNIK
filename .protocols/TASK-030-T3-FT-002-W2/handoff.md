# Handoff TASK-030
Manual implementation ready, status planned (strict preflight cannot pass since TASK-029 in_progress; no lifecycle fabrication). Owner separately authorized continuing development with pending local checks.
On machine with PostgreSQL Unix socket access and tools in PATH (Go>=1.24, sqlc 1.30.0, Node/npm, Playwright Chromium):
1. go -C backend test -count=1 -run '^TestRevokeInvitationFT002AC002$' -v ./cmd/rodnik
2. npm --prefix frontend run build:stage; (cd frontend && npx playwright test revoke-invitation.spec.ts --reporter=list)
3. go -C backend generate ./...; npm --prefix frontend run generate:api; go -C backend test -count=1 ./...; npm --prefix frontend run build:stage; npm --prefix frontend run test:smoke
4. Independent /verify TASK-030-T3-FT-002-W2 and /red-verify after actual evidence, owner resolves lifecycle.
Expected own list only, foreign sender and used/interview/revoked refusal, logout 401, persists after Go restart, both family snapshots unchanged; UI mobile and wide; no token/secret in evidence.
TASK-032 acceptance must serialize on same invitation row and state checks, atomic commit of bind/membership/used. TASK-033 journal remains separate. No push.
