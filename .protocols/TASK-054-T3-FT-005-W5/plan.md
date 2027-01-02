# Plan — TASK-054-T3-FT-005-W5

## Recovered execution scope / remaining verification
This plan summarizes the already documented implementation and the required remaining checks; it is not represented as a prospective plan or evidence of completed proof.

- Reuse archive lifecycle and direct-edit permission with separate portrait purpose, immutable initial/applied revisions, current manual pointer, legacy migration and history atomically; retain registered originals after replacement/clear.
- Publish only confirmed current revision/card descriptor; keep private photo access and portrait visibility independent; suppress unauthorized or unavailable thumbnail/original and avoid exposing album/media from unimplemented features.
- Existing implementation and tests are listed in [progress.md](progress.md).
- Execute all task gates on the final integrated snapshot, including real isolated PostgreSQL, local test S3 and pinned Chromium. Independent verification and semantic review remain pending where evidence cannot establish behavior. See verification.md/handoff.md.
